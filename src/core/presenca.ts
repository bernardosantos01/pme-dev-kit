import { and, eq, gt, lt, ne, sql } from "drizzle-orm";
import type { Contexto } from "./contexto";
import { db } from "./db";
import { presencas, utilizadores } from "./db/schema";

export const CANAL_PRESENCAS = "pme_presencas";
const VALIDADE_S = 40;

/** Regista que o utilizador está a ver/editar um recurso (ex.: "pessoas:<id>") e devolve quem mais está. */
export async function marcarPresenca(ctx: Contexto, recurso: string) {
  const [existente] = await db
    .select({ vistoEm: presencas.vistoEm })
    .from(presencas)
    .where(and(eq(presencas.utilizadorId, ctx.utilizador.id), eq(presencas.recurso, recurso)));
  await db
    .insert(presencas)
    .values({ utilizadorId: ctx.utilizador.id, recurso })
    .onConflictDoUpdate({ target: [presencas.utilizadorId, presencas.recurso], set: { vistoEm: new Date() } });
  const novo = !existente || existente.vistoEm.getTime() < Date.now() - VALIDADE_S * 1000;
  if (novo) await avisar(recurso);
  return quemEsta(ctx, recurso);
}

export async function sairPresenca(ctx: Contexto, recurso: string) {
  await db.delete(presencas).where(and(eq(presencas.utilizadorId, ctx.utilizador.id), eq(presencas.recurso, recurso)));
  await avisar(recurso);
}

export async function quemEsta(ctx: Contexto, recurso: string) {
  await db.delete(presencas).where(lt(presencas.vistoEm, sql`now() - interval '10 minutes'`));
  return db
    .select({ id: utilizadores.id, nome: utilizadores.nome })
    .from(presencas)
    .innerJoin(utilizadores, eq(utilizadores.id, presencas.utilizadorId))
    .where(
      and(
        eq(presencas.recurso, recurso),
        ne(presencas.utilizadorId, ctx.utilizador.id),
        gt(presencas.vistoEm, sql`now() - make_interval(secs => ${VALIDADE_S})`),
      ),
    );
}

async function avisar(recurso: string) {
  await db.execute(sql`select pg_notify(${CANAL_PRESENCAS}, ${JSON.stringify({ recurso })})`);
}
