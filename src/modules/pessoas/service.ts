import { and, asc, eq, ilike, inArray, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { diferencas, lancarConflito, marcarAtualizacao, registarAlteracao, transacao } from "@/core/alteracoes";
import { config } from "@/core/config";
import type { CampoExtra } from "@/core/config/schema";
import { exigir, tem, type Contexto } from "@/core/contexto";
import { db, type Tx } from "@/core/db";
import { utilizadores } from "@/core/db/schema";
import { ErroNaoEncontrado, ErroPermissao, ErroValidacao } from "@/core/erros";
import type { Permissao } from "@/core/permissoes";
import { pessoas } from "./schema";

// ---------- Validação ----------

const textoOpcional = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

function validadorCampoExtra(c: CampoExtra) {
  let v: z.ZodType;
  switch (c.tipo) {
    case "numero":
      v = z.coerce.number({ message: `${c.rotulo}: indique um número` });
      break;
    case "data":
      v = z.iso.date({ message: `${c.rotulo}: data inválida` });
      break;
    case "opcao":
      v = z.enum((c.opcoes ?? []) as [string, ...string[]], { message: `${c.rotulo}: escolha uma opção da lista` });
      break;
    default:
      v = z.string().trim().min(1);
  }
  // Campo vazio no formulário ("") conta como não preenchido.
  return z.preprocess((x) => (x === "" || x === null ? undefined : x), c.obrigatorio ? v : v.optional());
}

/** O esquema de validação depende da configuração do cliente (campos extra). */
export function esquemaPessoa() {
  const extras = config().camposExtra.pessoas;
  return z.object({
    nome: z.string().trim().min(2, "Indique o nome"),
    email: z.email("Email inválido").transform((v) => v.toLowerCase()),
    telefone: textoOpcional,
    cargo: textoOpcional,
    departamento: textoOpcional,
    gestorId: z
      .union([z.uuid(), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v ? v : null)),
    dataAdmissao: z
      .union([z.iso.date(), z.literal(""), z.null()])
      .optional()
      .transform((v) => (v ? v : null)),
    // "" (campo vazio) = usar o valor da empresa. Atenção: Number("") é 0, por isso o vazio é tratado antes.
    diasFeriasAno: z.preprocess(
      (x) => (x === "" || x == null ? null : x),
      z.coerce.number({ message: "Indique um número" }).int().min(0).max(60).nullable(),
    ),
    extra: z.object(Object.fromEntries(extras.map((c) => [c.chave, validadorCampoExtra(c)]))).default({}),
  });
}

export type DadosPessoa = z.input<ReturnType<typeof esquemaPessoa>>;

function validar(dados: unknown) {
  const r = esquemaPessoa().safeParse(dados);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[i.path.join(".")] ??= i.message;
    throw new ErroValidacao("Corrija os campos assinalados.", campos);
  }
  // Remove chaves extra vazias para não guardar "undefined".
  const extra = Object.fromEntries(Object.entries(r.data.extra).filter(([, v]) => v !== undefined));
  return { ...r.data, extra };
}

// ---------- Leitura ----------

const gestor = alias(pessoas, "gestor");

export async function listarPessoas(ctx: Contexto, filtro: { pesquisa?: string; incluirInativos?: boolean } = {}) {
  exigir(ctx, "pessoas.ver");
  const condicoes = [];
  if (!filtro.incluirInativos) condicoes.push(eq(pessoas.ativo, true));
  if (filtro.pesquisa) {
    const p = `%${filtro.pesquisa}%`;
    condicoes.push(or(ilike(pessoas.nome, p), ilike(pessoas.email, p), ilike(pessoas.departamento, p), ilike(pessoas.cargo, p)));
  }
  return db
    .select({
      id: pessoas.id,
      numero: pessoas.numero,
      nome: pessoas.nome,
      email: pessoas.email,
      cargo: pessoas.cargo,
      departamento: pessoas.departamento,
      gestorNome: gestor.nome,
      ativo: pessoas.ativo,
      extra: pessoas.extra,
      versao: pessoas.versao,
      atualizadoEm: pessoas.atualizadoEm,
    })
    .from(pessoas)
    .leftJoin(gestor, eq(gestor.id, pessoas.gestorId))
    .where(and(...condicoes))
    .orderBy(asc(pessoas.nome));
}

export async function obterPessoa(ctx: Contexto, id: string) {
  exigir(ctx, "pessoas.ver");
  const [p] = await db
    .select({ pessoa: pessoas, perfil: utilizadores.perfil })
    .from(pessoas)
    .leftJoin(utilizadores, eq(utilizadores.id, pessoas.utilizadorId))
    .where(eq(pessoas.id, id));
  if (!p) throw new ErroNaoEncontrado();
  return { ...p.pessoa, perfil: p.perfil };
}

/** Opções para o campo "gestor". */
export async function opcoesGestores(ctx: Contexto) {
  exigir(ctx, "pessoas.ver");
  return db
    .select({ id: pessoas.id, nome: pessoas.nome })
    .from(pessoas)
    .where(eq(pessoas.ativo, true))
    .orderBy(asc(pessoas.nome));
}

// ---------- Escrita ----------

async function validarGestor(tx: Tx, id: string | null, gestorId: string | null) {
  if (!gestorId) return;
  if (gestorId === id) throw new ErroValidacao("Uma pessoa não pode ser gestora de si própria.", { gestorId: "Escolha outra pessoa" });
  // Sobe a cadeia de chefias para impedir ciclos (A gere B que gere A).
  let atual: string | null = gestorId;
  for (let i = 0; atual && i < 50; i++) {
    if (atual === id) throw new ErroValidacao("Esta escolha criaria um ciclo de chefias.", { gestorId: "Ciclo de chefias" });
    const [g] = await tx.select({ gestorId: pessoas.gestorId }).from(pessoas).where(eq(pessoas.id, atual));
    if (!g) throw new ErroValidacao("O gestor escolhido não existe.", { gestorId: "Não existe" });
    atual = g.gestorId;
  }
}

/** Cria a pessoa e, opcionalmente, a conta de acesso com o perfil indicado. */
export async function criarPessoa(ctx: Contexto, dados: unknown, acesso?: { perfil: string } | null) {
  exigir(ctx, "pessoas.editar");
  const v = validar(dados);
  if (acesso) validarPerfil(ctx, acesso.perfil);
  return transacao(async (tx) => {
    await validarGestor(tx, null, v.gestorId);
    let utilizadorId: string | null = null;
    if (acesso) {
      const [u] = await tx
        .insert(utilizadores)
        .values({ email: v.email, nome: v.nome, perfil: acesso.perfil, criadoPor: ctx.utilizador.id, atualizadoPor: ctx.utilizador.id })
        .returning({ id: utilizadores.id });
      utilizadorId = u.id;
    }
    const [p] = await tx
      .insert(pessoas)
      .values({ ...v, utilizadorId, criadoPor: ctx.utilizador.id, atualizadoPor: ctx.utilizador.id })
      .returning();
    await registarAlteracao(tx, ctx, { tabela: "pessoas", registoId: p.id, acao: "criar", depois: v });
    return p;
  });
}

/**
 * Atualiza com bloqueio otimista: só grava se ninguém alterou a pessoa desde a versão que o utilizador abriu.
 */
export async function atualizarPessoa(ctx: Contexto, id: string, versao: number, dados: unknown, perfil?: string | null) {
  exigir(ctx, "pessoas.editar");
  const v = validar(dados);
  if (perfil) validarPerfil(ctx, perfil);
  // Só altera os campos enviados: um campo ausente nunca apaga o valor guardado.
  const enviados = new Set(Object.keys((dados ?? {}) as object));
  const valores = Object.fromEntries(Object.entries(v).filter(([k]) => enviados.has(k))) as Partial<typeof v>;
  return transacao(async (tx) => {
    const [antes] = await tx.select().from(pessoas).where(eq(pessoas.id, id));
    if (!antes) throw new ErroNaoEncontrado();
    if (enviados.has("gestorId")) await validarGestor(tx, id, v.gestorId);
    const [depois] = await tx
      .update(pessoas)
      .set({ ...valores, ...marcarAtualizacao(ctx, pessoas) })
      .where(and(eq(pessoas.id, id), eq(pessoas.versao, versao)))
      .returning();
    if (!depois) return lancarConflito(tx, antes);

    const d = diferencas(antes, depois);
    if (antes.utilizadorId) {
      const [u] = await tx.select().from(utilizadores).where(eq(utilizadores.id, antes.utilizadorId));
      const alteracoesConta: Partial<typeof utilizadores.$inferInsert> = {};
      if (u.nome !== v.nome) alteracoesConta.nome = v.nome;
      if (u.email !== v.email) alteracoesConta.email = v.email;
      if (perfil && u.perfil !== perfil) {
        alteracoesConta.perfil = perfil;
        d.antes.perfil = u.perfil;
        d.depois.perfil = perfil;
      }
      if (Object.keys(alteracoesConta).length > 0)
        await tx.update(utilizadores).set({ ...alteracoesConta, ...marcarAtualizacao(ctx, utilizadores) }).where(eq(utilizadores.id, u.id));
    }
    await registarAlteracao(tx, ctx, { tabela: "pessoas", registoId: id, acao: "editar", antes: d.antes, depois: d.depois });
    return depois;
  });
}

/** Desativar em vez de apagar: pedidos e despesas antigos continuam a apontar para a pessoa. */
export async function definirAtivo(ctx: Contexto, id: string, versao: number, ativo: boolean) {
  exigir(ctx, "pessoas.editar");
  return transacao(async (tx) => {
    const [antes] = await tx.select().from(pessoas).where(eq(pessoas.id, id));
    if (!antes) throw new ErroNaoEncontrado();
    const [depois] = await tx
      .update(pessoas)
      .set({ ativo, ...marcarAtualizacao(ctx, pessoas) })
      .where(and(eq(pessoas.id, id), eq(pessoas.versao, versao)))
      .returning();
    if (!depois) return lancarConflito(tx, antes);
    if (antes.utilizadorId) await tx.update(utilizadores).set({ ativo }).where(eq(utilizadores.id, antes.utilizadorId));
    await registarAlteracao(tx, ctx, {
      tabela: "pessoas",
      registoId: id,
      acao: ativo ? "reativar" : "desativar",
      antes: { ativo: antes.ativo },
      depois: { ativo },
    });
    return depois;
  });
}

function validarPerfil(ctx: Contexto, perfil: string) {
  if (!tem(ctx, "admin.utilizadores")) throw new ErroPermissao("Só um administrador pode atribuir perfis.");
  if (!config().perfis[perfil]) throw new ErroValidacao("Perfil desconhecido.", { perfil: "Perfil desconhecido" });
}

// ---------- Utilitários para outros módulos ----------

/** Utilizadores ativos cujo perfil tem a permissão indicada. */
export async function utilizadoresComPermissao(tx: Tx, p: Permissao) {
  const perfis = Object.entries(config().perfis)
    .filter(([, v]) => v.permissoes.includes(p))
    .map(([k]) => k);
  if (perfis.length === 0) return [];
  const r = await tx
    .select({ id: utilizadores.id })
    .from(utilizadores)
    .where(and(eq(utilizadores.ativo, true), inArray(utilizadores.perfil, perfis)));
  return r.map((x) => x.id);
}

/** Conta de acesso do gestor direto de uma pessoa (se tiver). */
export async function utilizadorDoGestor(tx: Tx, pessoaId: string) {
  const [r] = await tx
    .select({ utilizadorId: gestor.utilizadorId })
    .from(pessoas)
    .innerJoin(gestor, eq(gestor.id, pessoas.gestorId))
    .where(and(eq(pessoas.id, pessoaId), eq(gestor.ativo, true)));
  return r?.utilizadorId ?? null;
}

/** Valor de um campo extra para mostrar numa lista. */
export function textoExtra(v: unknown) {
  if (v == null) return "";
  return String(v);
}
