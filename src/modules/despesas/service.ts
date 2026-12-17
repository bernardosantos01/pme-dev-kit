import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { diferencas, lancarConflito, marcarAtualizacao, registarAlteracao, transacao } from "@/core/alteracoes";
import { config } from "@/core/config";
import { exigir, tem, type Contexto } from "@/core/contexto";
import { db, type Tx } from "@/core/db";
import { ErroApp, ErroNaoEncontrado, ErroPermissao, ErroValidacao } from "@/core/erros";
import { notificar } from "@/core/notificacoes";
import { pessoas } from "@/modules/pessoas/schema";
import { utilizadorDoGestor, utilizadoresComPermissao } from "@/modules/pessoas/service";
import { despesas, type EstadoDespesa } from "./schema";

/** Converte "12,50" ou "12.50" em 1250 cêntimos. */
export function paraCentimos(v: string): number | null {
  const limpo = v.trim().replace(/\s|€/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return null;
  return Math.round(Number(limpo) * 100);
}

export function formatarValor(centimos: number) {
  return new Intl.NumberFormat("pt-PT", { style: "currency", currency: config().despesas.moeda }).format(centimos / 100);
}

const esquema = z.object({
  data: z.iso.date("Data inválida"),
  categoria: z.string().refine((c) => config().despesas.categorias.includes(c), "Escolha uma categoria da lista"),
  descricao: z.string().trim().min(3, "Descreva a despesa").max(300),
  valor: z
    .string()
    .transform((v, c) => {
      const n = paraCentimos(v);
      if (n == null || n <= 0) {
        c.addIssue({ code: "custom", message: "Valor inválido (ex.: 12,50)" });
        return z.NEVER;
      }
      return n;
    })
    .refine((n) => n <= 10_000_00, "Valor acima de 10 000 €: fale com o financeiro"),
});

function validar(dados: unknown) {
  const r = esquema.safeParse(dados);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[i.path.join(".")] ??= i.message;
    throw new ErroValidacao("Corrija os campos assinalados.", campos);
  }
  if (r.data.data > new Date().toISOString().slice(0, 10)) throw new ErroValidacao("A data não pode ser futura.", { data: "Data futura" });
  return r.data;
}

/** Até ao limite, decide o gestor direto; acima, quem tem despesas.aprovar_todos (ex.: financeiro). */
async function aprovadores(tx: Tx, pessoaId: string, valor: number) {
  if (valor <= config().despesas.limiteGestorCentimos) {
    const g = await utilizadorDoGestor(tx, pessoaId);
    if (g) return [g];
  }
  return utilizadoresComPermissao(tx, "despesas.aprovar_todos");
}

export async function registarDespesa(ctx: Contexto, dados: unknown) {
  exigir(ctx, "despesas.registar");
  if (!ctx.pessoaId) throw new ErroApp("A sua conta não está ligada a uma ficha de pessoa.");
  const v = validar(dados);
  const pessoaId = ctx.pessoaId;
  return transacao(async (tx, depois) => {
    const [d] = await tx
      .insert(despesas)
      .values({
        pessoaId,
        data: v.data,
        categoria: v.categoria,
        descricao: v.descricao,
        valorCentimos: v.valor,
        criadoPor: ctx.utilizador.id,
        atualizadoPor: ctx.utilizador.id,
      })
      .returning();
    await registarAlteracao(tx, ctx, { tabela: "despesas", registoId: d.id, acao: "submeter", depois: d });
    await notificar(tx, depois, await aprovadores(tx, pessoaId, v.valor), {
      evento: "despesas.submetida",
      titulo: `${ctx.utilizador.nome} submeteu uma despesa de ${formatarValor(v.valor)}`,
      texto: `${v.categoria}: ${v.descricao}`,
      link: "/despesas/aprovacoes",
    });
    return d;
  });
}

/** Só enquanto estiver submetida (antes de decidida) e só pelo próprio. */
export async function editarDespesa(ctx: Contexto, id: string, versao: number, dados: unknown) {
  const v = validar(dados);
  return transacao(async (tx) => {
    const [antes] = await tx.select().from(despesas).where(eq(despesas.id, id));
    if (!antes) throw new ErroNaoEncontrado();
    if (antes.pessoaId !== ctx.pessoaId) throw new ErroPermissao();
    const [d] = await tx
      .update(despesas)
      .set({ data: v.data, categoria: v.categoria, descricao: v.descricao, valorCentimos: v.valor, ...marcarAtualizacao(ctx, despesas) })
      .where(and(eq(despesas.id, id), eq(despesas.versao, versao), eq(despesas.estado, "submetida")))
      .returning();
    if (!d) return lancarConflito(tx, antes);
    const dif = diferencas(antes, d);
    await registarAlteracao(tx, ctx, { tabela: "despesas", registoId: id, acao: "editar", antes: dif.antes, depois: dif.depois });
    return d;
  });
}

async function podeDecidir(tx: Tx, ctx: Contexto, d: { pessoaId: string; valorCentimos: number }) {
  if (d.pessoaId === ctx.pessoaId) return false;
  if (tem(ctx, "despesas.aprovar_todos")) return true;
  if (!tem(ctx, "despesas.aprovar_equipa") || !ctx.pessoaId) return false;
  if (d.valorCentimos > config().despesas.limiteGestorCentimos) return false;
  const [p] = await tx.select({ gestorId: pessoas.gestorId }).from(pessoas).where(eq(pessoas.id, d.pessoaId));
  return p?.gestorId === ctx.pessoaId;
}

async function mudarEstado(
  ctx: Contexto,
  id: string,
  versao: number,
  de: EstadoDespesa,
  para: EstadoDespesa,
  verificar: (tx: Tx, d: typeof despesas.$inferSelect) => Promise<boolean>,
  comentario?: string | null,
) {
  return transacao(async (tx, depois) => {
    const [antes] = await tx.select().from(despesas).where(eq(despesas.id, id));
    if (!antes) throw new ErroNaoEncontrado();
    if (!(await verificar(tx, antes))) throw new ErroPermissao();
    if (antes.estado !== de && antes.versao === versao) throw new ErroApp(`Esta despesa já não está ${de}.`);
    const extra =
      para === "paga"
        ? { pagaEm: new Date() }
        : { decididoPor: ctx.utilizador.id, decididoEm: new Date(), comentarioDecisao: comentario || null };
    const [d] = await tx
      .update(despesas)
      .set({ estado: para, ...extra, ...marcarAtualizacao(ctx, despesas) })
      .where(and(eq(despesas.id, id), eq(despesas.versao, versao), eq(despesas.estado, de)))
      .returning();
    if (!d) return lancarConflito(tx, antes);
    await registarAlteracao(tx, ctx, {
      tabela: "despesas",
      registoId: id,
      acao: para === "aprovada" ? "aprovar" : para === "rejeitada" ? "rejeitar" : "pagar",
      antes: { estado: de },
      depois: { estado: para, ...(comentario ? { comentarioDecisao: comentario } : {}) },
    });
    const [p] = await tx.select({ utilizadorId: pessoas.utilizadorId }).from(pessoas).where(eq(pessoas.id, d.pessoaId));
    if (p?.utilizadorId)
      await notificar(tx, depois, [p.utilizadorId], {
        evento: `despesas.${para}`,
        titulo: `A sua despesa de ${formatarValor(d.valorCentimos)} foi ${para}`,
        texto: `${d.descricao}${comentario ? ` · "${comentario}"` : ""}`,
        link: "/despesas",
      });
    if (para === "aprovada") {
      const financeiro = await utilizadoresComPermissao(tx, "despesas.pagar");
      await notificar(tx, depois, financeiro, {
        evento: "despesas.para_pagar",
        titulo: `Despesa aprovada para pagamento: ${formatarValor(d.valorCentimos)}`,
        texto: d.descricao,
        link: "/despesas/aprovacoes",
      });
    }
    return d;
  });
}

export function decidirDespesa(ctx: Contexto, id: string, versao: number, decisao: "aprovada" | "rejeitada", comentario?: string | null) {
  return mudarEstado(ctx, id, versao, "submetida", decisao, (tx, d) => podeDecidir(tx, ctx, d), comentario);
}

export function pagarDespesa(ctx: Contexto, id: string, versao: number) {
  return mudarEstado(ctx, id, versao, "aprovada", "paga", async () => tem(ctx, "despesas.pagar"));
}

// ---------- Leitura ----------

const colunas = {
  id: despesas.id,
  pessoaId: despesas.pessoaId,
  pessoaNome: pessoas.nome,
  data: despesas.data,
  categoria: despesas.categoria,
  descricao: despesas.descricao,
  valorCentimos: despesas.valorCentimos,
  estado: despesas.estado,
  comentarioDecisao: despesas.comentarioDecisao,
  versao: despesas.versao,
};

export async function minhasDespesas(ctx: Contexto) {
  exigir(ctx, "despesas.registar");
  if (!ctx.pessoaId) return [];
  return db
    .select(colunas)
    .from(despesas)
    .innerJoin(pessoas, eq(pessoas.id, despesas.pessoaId))
    .where(eq(despesas.pessoaId, ctx.pessoaId))
    .orderBy(desc(despesas.data), desc(despesas.criadoEm));
}

/** Despesas submetidas que este utilizador pode decidir e aprovadas por pagar (se tiver essa permissão). */
export async function despesasParaTratar(ctx: Contexto) {
  exigir(ctx, "despesas.aprovar_equipa", "despesas.aprovar_todos", "despesas.pagar");
  const estados: EstadoDespesa[] = [];
  if (tem(ctx, "despesas.aprovar_equipa") || tem(ctx, "despesas.aprovar_todos")) estados.push("submetida");
  if (tem(ctx, "despesas.pagar")) estados.push("aprovada");
  if (estados.length === 0) return [];
  const linhas = await db
    .select({ ...colunas, gestorId: pessoas.gestorId })
    .from(despesas)
    .innerJoin(pessoas, eq(pessoas.id, despesas.pessoaId))
    .where(inArray(despesas.estado, estados))
    .orderBy(asc(despesas.data));
  const limite = config().despesas.limiteGestorCentimos;
  return linhas.filter((d) => {
    if (d.pessoaId === ctx.pessoaId) return false;
    if (d.estado === "aprovada") return true;
    if (tem(ctx, "despesas.aprovar_todos")) return true;
    return d.gestorId === ctx.pessoaId && d.valorCentimos <= limite;
  });
}

/** Totais por estado, para o painel. */
export async function totaisDespesas(ctx: Contexto) {
  exigir(ctx, "despesas.registar");
  if (!ctx.pessoaId) return [];
  return db
    .select({ estado: despesas.estado, total: sql<number>`sum(${despesas.valorCentimos})::int`, n: sql<number>`count(*)::int` })
    .from(despesas)
    .where(eq(despesas.pessoaId, ctx.pessoaId))
    .groupBy(despesas.estado);
}

/** Todas as despesas (para exportar para Excel). */
export async function todasDespesas(ctx: Contexto) {
  exigir(ctx, "despesas.aprovar_todos", "despesas.pagar");
  return db
    .select(colunas)
    .from(despesas)
    .innerJoin(pessoas, eq(pessoas.id, despesas.pessoaId))
    .orderBy(desc(despesas.data));
}
