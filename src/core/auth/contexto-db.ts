import { eq } from "drizzle-orm";
import { config } from "@/core/config";
import type { Contexto } from "@/core/contexto";
import { db } from "@/core/db";
import { utilizadores } from "@/core/db/schema";
import type { Permissao } from "@/core/permissoes";
import { pessoas } from "@/modules/pessoas/schema";

/** Constrói o contexto a partir de um utilizador da base de dados (o perfil é sempre lido de novo). */
export async function contextoDeUtilizador(email: string): Promise<Contexto | null> {
  const u = await db.query.utilizadores.findFirst({ where: eq(utilizadores.email, email.toLowerCase()) });
  if (!u || !u.ativo) return null;
  const [p] = await db.select({ id: pessoas.id }).from(pessoas).where(eq(pessoas.utilizadorId, u.id));
  const permissoes = new Set<Permissao>(config().perfis[u.perfil]?.permissoes ?? []);
  return {
    utilizador: { id: u.id, nome: u.nome, email: u.email, perfil: u.perfil },
    pessoaId: p?.id ?? null,
    permissoes,
  };
}

