import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { lancarConflito, marcarAtualizacao, registarAlteracao, transacao } from "@/core/alteracoes";
import { config } from "@/core/config";
import { exigir, tem, type Contexto } from "@/core/contexto";
import { db, type Tx } from "@/core/db";
import { ErroApp, ErroNaoEncontrado, ErroPermissao, ErroValidacao } from "@/core/erros";
import { notificar } from "@/core/notificacoes";
import { pessoas } from "@/modules/pessoas/schema";
import { utilizadorDoGestor, utilizadoresComPermissao } from "@/modules/pessoas/service";
import { diasUteis } from "./calendario";
import { pedidosFerias } from "./schema";

const opcoesCalendario = () => ({ municipais: config().ferias.feriadosMunicipais, carnaval: config().ferias.carnavalFeriado });

export function contarDias(inicio: string, fim: string) {
  return diasUteis(inicio, fim, opcoesCalendario());
}

const esquemaPedido = z
  .object({
    pessoaId: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    tipo: z.string(),
    inicio: z.iso.date("Data de início inválida"),
    fim: z.iso.date("Data de fim inválida"),
    observacoes: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((v) => v || null),
  })
  .refine((v) => v.fim >= v.inicio, { message: "O fim tem de ser igual ou posterior ao início", path: ["fim"] })
  .refine((v) => v.inicio.slice(0, 4) === v.fim.slice(0, 4), {
    message: "Um pedido não pode atravessar o ano: divida-o em dois",
    path: ["fim"],
  })
  .refine((v) => config().ferias.tipos.includes(v.tipo), { message: "Tipo desconhecido", path: ["tipo"] });

/** Saldo de férias de um ano: direito, aprovados e pendentes (só os tipos que descontam). */
export async function saldo(exec: Tx | typeof db, pessoaId: string, ano: number) {
  const [p] = await exec.select({ dias: pessoas.diasFeriasAno }).from(pessoas).where(eq(pessoas.id, pessoaId));
  if (!p) throw new ErroNaoEncontrado();
  const direito = p.dias ?? config().ferias.diasPorAno;
  const tipos = config().ferias.tiposQueDescontam;
  const linhas = await exec
    .select({ estado: pedidosFerias.estado, dias: sql<number>`coalesce(sum(${pedidosFerias.diasUteis}), 0)::int` })
    .from(pedidosFerias)
    .where(
      and(
        eq(pedidosFerias.pessoaId, pessoaId),
        inArray(pedidosFerias.estado, ["aprovado", "pendente"]),
        tipos.length ? inArray(pedidosFerias.tipo, tipos) : sql`false`,
        gte(pedidosFerias.inicio, `${ano}-01-01`),
        lte(pedidosFerias.inicio, `${ano}-12-31`),
      ),
    )
    .groupBy(pedidosFerias.estado);
  const aprovados = linhas.find((l) => l.estado === "aprovado")?.dias ?? 0;
  const pendentes = linhas.find((l) => l.estado === "pendente")?.dias ?? 0;
  return { direito, aprovados, pendentes, disponiveis: direito - aprovados - pendentes };
}

/** Quem deve decidir: o gestor direto; se não houver, quem pode aprovar todos. */
async function aprovadores(tx: Tx, pessoaId: string) {
  const g = await utilizadorDoGestor(tx, pessoaId);
  return g ? [g] : utilizadoresComPermissao(tx, "ferias.aprovar_todos");
}

export async function pedirFerias(ctx: Contexto, dados: unknown) {
  exigir(ctx, "ferias.pedir");
  const r = esquemaPedido.safeParse(dados);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[i.path.join(".")] ??= i.message;
    throw new ErroValidacao(r.error.issues[0].message, campos);
  }
  const v = r.data;
  const pessoaId = v.pessoaId ?? ctx.pessoaId;
  if (!pessoaId) throw new ErroApp("A sua conta não está ligada a uma ficha de pessoa.");
  if (pessoaId !== ctx.pessoaId && !tem(ctx, "ferias.aprovar_todos"))
    throw new ErroPermissao("Só pode registar pedidos para si próprio.");

  const dias = contarDias(v.inicio, v.fim);
  if (dias === 0) throw new ErroValidacao("O período escolhido não tem dias úteis.", { inicio: "Sem dias úteis" });

  return transacao(async (tx, depois) => {
    // Bloqueia a ficha da pessoa: dois pedidos simultâneos da mesma pessoa são tratados um de cada vez,
    // por isso o saldo nunca é ultrapassado.
    const [p] = await tx.select({ nome: pessoas.nome, ativo: pessoas.ativo }).from(pessoas).where(eq(pessoas.id, pessoaId)).for("update");
    if (!p?.ativo) throw new ErroNaoEncontrado();
    if (config().ferias.tiposQueDescontam.includes(v.tipo)) {
      const s = await saldo(tx, pessoaId, Number(v.inicio.slice(0, 4)));
      if (dias > s.disponiveis)
        throw new ErroValidacao(`Saldo insuficiente: pede ${dias} dias úteis e tem ${s.disponiveis} disponíveis.`, { fim: "Saldo insuficiente" });
    }
    const [pedido] = await tx
      .insert(pedidosFerias)
      .values({
        pessoaId,
        tipo: v.tipo,
        inicio: v.inicio,
        fim: v.fim,
        diasUteis: dias,
        observacoes: v.observacoes,
        criadoPor: ctx.utilizador.id,
        atualizadoPor: ctx.utilizador.id,
      })
      .returning();
    await registarAlteracao(tx, ctx, { tabela: "pedidos_ferias", registoId: pedido.id, acao: "pedir", depois: pedido });
    await notificar(tx, depois, await aprovadores(tx, pessoaId), {
      evento: "ferias.pedido",
      titulo: `${p.nome} pediu ${v.tipo.toLowerCase()}`,
      texto: `${formatarPeriodo(v.inicio, v.fim)} (${dias} dias úteis)`,
      link: "/ferias/aprovacoes",
    });
    return pedido;
  });
}

async function podeDecidir(tx: Tx, ctx: Contexto, pessoaId: string) {
  if (pessoaId === ctx.pessoaId) return false; // nunca aprovar os próprios pedidos
  if (tem(ctx, "ferias.aprovar_todos")) return true;
  if (!tem(ctx, "ferias.aprovar_equipa") || !ctx.pessoaId) return false;
  const [p] = await tx.select({ gestorId: pessoas.gestorId }).from(pessoas).where(eq(pessoas.id, pessoaId));
  return p?.gestorId === ctx.pessoaId;
}

/**
 * Aprovar ou rejeitar. Se dois gestores decidirem ao mesmo tempo, só o primeiro grava:
 * o segundo recebe um conflito com a decisão que já foi tomada.
 */
export async function decidirFerias(
  ctx: Contexto,
  id: string,
  versao: number,
  decisao: "aprovado" | "rejeitado",
  comentario?: string | null,
) {
  return transacao(async (tx, depois) => {
    const [antes] = await tx.select().from(pedidosFerias).where(eq(pedidosFerias.id, id));
    if (!antes) throw new ErroNaoEncontrado();
    if (!(await podeDecidir(tx, ctx, antes.pessoaId))) throw new ErroPermissao("Não pode decidir este pedido.");
    if (antes.estado !== "pendente" && antes.versao === versao) throw new ErroApp("Este pedido já não está pendente.");
    const [d] = await tx
      .update(pedidosFerias)
      .set({
        estado: decisao,
        decididoPor: ctx.utilizador.id,
        decididoEm: new Date(),
        comentarioDecisao: comentario || null,
        ...marcarAtualizacao(ctx, pedidosFerias),
      })
      .where(and(eq(pedidosFerias.id, id), eq(pedidosFerias.versao, versao), eq(pedidosFerias.estado, "pendente")))
      .returning();
    if (!d) return lancarConflito(tx, antes);
    await registarAlteracao(tx, ctx, {
      tabela: "pedidos_ferias",
      registoId: id,
      acao: decisao === "aprovado" ? "aprovar" : "rejeitar",
      antes: { estado: antes.estado },
      depois: { estado: d.estado, comentarioDecisao: d.comentarioDecisao },
    });
    const [p] = await tx.select({ utilizadorId: pessoas.utilizadorId }).from(pessoas).where(eq(pessoas.id, d.pessoaId));
    if (p?.utilizadorId)
      await notificar(tx, depois, [p.utilizadorId], {
        evento: `ferias.${decisao}`,
        titulo: `O seu pedido de ${d.tipo.toLowerCase()} foi ${decisao}`,
        texto: `${formatarPeriodo(d.inicio, d.fim)} · decidido por ${ctx.utilizador.nome}${d.comentarioDecisao ? `: "${d.comentarioDecisao}"` : ""}`,
        link: "/ferias",
      });
    return d;
  });
}

export async function cancelarFerias(ctx: Contexto, id: string, versao: number) {
  return transacao(async (tx, depois) => {
    const [antes] = await tx.select().from(pedidosFerias).where(eq(pedidosFerias.id, id));
    if (!antes) throw new ErroNaoEncontrado();
    if (antes.pessoaId !== ctx.pessoaId && !tem(ctx, "ferias.aprovar_todos")) throw new ErroPermissao();
    if (!["pendente", "aprovado"].includes(antes.estado)) throw new ErroApp("Este pedido já não pode ser cancelado.");
    if (antes.estado === "aprovado" && antes.inicio <= hoje()) throw new ErroApp("Não pode cancelar férias que já começaram.");
    const [d] = await tx
      .update(pedidosFerias)
      .set({ estado: "cancelado", ...marcarAtualizacao(ctx, pedidosFerias) })
      .where(and(eq(pedidosFerias.id, id), eq(pedidosFerias.versao, versao)))
      .returning();
    if (!d) return lancarConflito(tx, antes);
    await registarAlteracao(tx, ctx, {
      tabela: "pedidos_ferias",
      registoId: id,
      acao: "cancelar",
      antes: { estado: antes.estado },
      depois: { estado: "cancelado" },
    });
    if (antes.estado === "aprovado")
      await notificar(tx, depois, await aprovadores(tx, antes.pessoaId), {
        evento: "ferias.cancelado",
        titulo: `${ctx.utilizador.nome} cancelou férias aprovadas`,
        texto: formatarPeriodo(antes.inicio, antes.fim),
        link: "/ferias/mapa",
      });
    return d;
  });
}

// ---------- Leitura ----------

const colunasLista = {
  id: pedidosFerias.id,
  pessoaId: pedidosFerias.pessoaId,
  pessoaNome: pessoas.nome,
  departamento: pessoas.departamento,
  tipo: pedidosFerias.tipo,
  inicio: pedidosFerias.inicio,
  fim: pedidosFerias.fim,
  diasUteis: pedidosFerias.diasUteis,
  estado: pedidosFerias.estado,
  observacoes: pedidosFerias.observacoes,
  comentarioDecisao: pedidosFerias.comentarioDecisao,
  versao: pedidosFerias.versao,
  criadoEm: pedidosFerias.criadoEm,
};

export async function meusPedidos(ctx: Contexto) {
  exigir(ctx, "ferias.pedir");
  if (!ctx.pessoaId) return [];
  return db
    .select(colunasLista)
    .from(pedidosFerias)
    .innerJoin(pessoas, eq(pessoas.id, pedidosFerias.pessoaId))
    .where(eq(pedidosFerias.pessoaId, ctx.pessoaId))
    .orderBy(desc(pedidosFerias.inicio));
}

/** Pedidos pendentes que este utilizador pode decidir. */
export async function pedidosParaDecidir(ctx: Contexto) {
  exigir(ctx, "ferias.aprovar_equipa", "ferias.aprovar_todos");
  const condicoes = [eq(pedidosFerias.estado, "pendente")];
  if (!tem(ctx, "ferias.aprovar_todos")) {
    if (!ctx.pessoaId) return [];
    condicoes.push(eq(pessoas.gestorId, ctx.pessoaId));
  }
  const linhas = await db
    .select(colunasLista)
    .from(pedidosFerias)
    .innerJoin(pessoas, eq(pessoas.id, pedidosFerias.pessoaId))
    .where(and(...condicoes))
    .orderBy(asc(pedidosFerias.inicio));
  return linhas.filter((l) => l.pessoaId !== ctx.pessoaId);
}

/** Ausências aprovadas e pendentes que tocam no mês, para o mapa da equipa. */
export async function mapaDoMes(ctx: Contexto, ano: number, mes: number) {
  exigir(ctx, "ferias.ver_mapa");
  const primeiro = `${ano}-${String(mes).padStart(2, "0")}-01`;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);
  const [ausencias, equipa] = await Promise.all([
    db
      .select(colunasLista)
      .from(pedidosFerias)
      .innerJoin(pessoas, eq(pessoas.id, pedidosFerias.pessoaId))
      .where(and(inArray(pedidosFerias.estado, ["aprovado", "pendente"]), lte(pedidosFerias.inicio, ultimo), gte(pedidosFerias.fim, primeiro))),
    db
      .select({ id: pessoas.id, nome: pessoas.nome, departamento: pessoas.departamento })
      .from(pessoas)
      .where(eq(pessoas.ativo, true))
      .orderBy(asc(pessoas.departamento), asc(pessoas.nome)),
  ]);
  return { ausencias, equipa, primeiro, ultimo };
}

export function hoje() {
  return new Date().toISOString().slice(0, 10);
}

export function formatarPeriodo(inicio: string, fim: string) {
  const f = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  return inicio === fim ? f(inicio) : `${f(inicio)} a ${f(fim)}`;
}
