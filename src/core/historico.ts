import { and, desc, eq, type SQL } from "drizzle-orm";
import { exigir, type Contexto } from "./contexto";
import { db } from "./db";
import { historico, utilizadores } from "./db/schema";
import type { Permissao } from "./permissoes";

export type LinhaHistorico = Awaited<ReturnType<typeof lerHistorico>>[number];

async function lerHistorico(where: SQL | undefined, limite: number) {
  return db
    .select({
      id: historico.id,
      tabela: historico.tabela,
      registoId: historico.registoId,
      acao: historico.acao,
      antes: historico.antes,
      depois: historico.depois,
      criadoEm: historico.criadoEm,
      utilizador: utilizadores.nome,
    })
    .from(historico)
    .leftJoin(utilizadores, eq(utilizadores.id, historico.utilizadorId))
    .where(where)
    .orderBy(desc(historico.id))
    .limit(limite);
}

/** Histórico de um registo. Quem pode editar o registo pode ver o seu histórico. */
export async function historicoDoRegisto(ctx: Contexto, tabela: string, registoId: string, permissao: Permissao) {
  exigir(ctx, "historico.ver", permissao);
  return lerHistorico(and(eq(historico.tabela, tabela), eq(historico.registoId, registoId)), 200);
}

export async function historicoGeral(ctx: Contexto, filtro: { tabela?: string } = {}) {
  exigir(ctx, "historico.ver");
  return lerHistorico(filtro.tabela ? eq(historico.tabela, filtro.tabela) : undefined, 300);
}
