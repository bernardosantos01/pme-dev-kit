import { eq, sql } from "drizzle-orm";
import type { Contexto } from "./contexto";
import { db, type Tx } from "./db";
import { historico, utilizadores } from "./db/schema";
import { ErroConflito, ErroNaoEncontrado } from "./erros";

export const CANAL_ALTERACOES = "pme_alteracoes";

export type EventoAlteracao = {
  tabela: string;
  id: string;
  acao: string;
  porId: string;
  porNome: string;
};

/** Trabalho a fazer só depois do commit (ex.: enviar emails), para nunca notificar algo que foi desfeito. */
export type DepoisDoCommit = (f: () => Promise<void>) => void;

/**
 * Corre uma transação. Tudo o que for gravado (dados, histórico, notificações)
 * fica ou desaparece em conjunto.
 */
export async function transacao<T>(fn: (tx: Tx, depois: DepoisDoCommit) => Promise<T>): Promise<T> {
  const pendentes: (() => Promise<void>)[] = [];
  const r = await db.transaction((tx) => fn(tx, (f) => pendentes.push(f)));
  for (const f of pendentes) f().catch((e) => console.error("Falha depois do commit:", e));
  return r;
}

/**
 * Grava a alteração no histórico e avisa, em tempo real, os outros utilizadores ligados.
 * O aviso (pg_notify) só é entregue se a transação fizer commit.
 */
export async function registarAlteracao(
  tx: Tx,
  ctx: Contexto,
  a: { tabela: string; registoId: string; acao: string; antes?: unknown; depois?: unknown },
) {
  await tx.insert(historico).values({
    tabela: a.tabela,
    registoId: a.registoId,
    acao: a.acao,
    antes: a.antes ?? null,
    depois: a.depois ?? null,
    utilizadorId: ctx.utilizador.id,
  });
  const evento: EventoAlteracao = {
    tabela: a.tabela,
    id: a.registoId,
    acao: a.acao,
    porId: ctx.utilizador.id,
    porNome: ctx.utilizador.nome,
  };
  await tx.execute(sql`select pg_notify(${CANAL_ALTERACOES}, ${JSON.stringify(evento)})`);
}

/**
 * Bloqueio otimista: chamado quando um UPDATE ... WHERE versao = X não alterou nenhuma linha.
 * Descobre se o registo desapareceu ou se outra pessoa o alterou, e lança o erro certo.
 */
export async function lancarConflito(
  tx: Tx,
  atual: (Record<string, unknown> & { versao: number; atualizadoPor: string | null; atualizadoEm: Date }) | undefined,
): Promise<never> {
  if (!atual) throw new ErroNaoEncontrado();
  let nome: string | null = null;
  if (atual.atualizadoPor) {
    const [u] = await tx
      .select({ nome: utilizadores.nome })
      .from(utilizadores)
      .where(eq(utilizadores.id, atual.atualizadoPor));
    nome = u?.nome ?? null;
  }
  throw new ErroConflito({
    versaoAtual: atual.versao,
    alteradoPor: nome,
    alteradoEm: atual.atualizadoEm.toISOString(),
    atual: JSON.parse(JSON.stringify(atual)),
  });
}

/** Valores comuns de um UPDATE versionado. */
export function marcarAtualizacao(ctx: Contexto, coluna: { versao: unknown }) {
  return {
    versao: sql`${coluna.versao} + 1`,
    atualizadoEm: new Date(),
    atualizadoPor: ctx.utilizador.id,
  };
}

/** Diferenças campo a campo, para guardar no histórico só o que mudou. */
export function diferencas(antes: Record<string, unknown>, depois: Record<string, unknown>) {
  const a: Record<string, unknown> = {};
  const d: Record<string, unknown> = {};
  for (const k of Object.keys(depois)) {
    if (["versao", "atualizadoEm", "atualizadoPor"].includes(k)) continue;
    if (JSON.stringify(antes[k]) !== JSON.stringify(depois[k])) {
      a[k] = antes[k];
      d[k] = depois[k];
    }
  }
  return { antes: a, depois: d, mudou: Object.keys(d).length > 0 };
}
