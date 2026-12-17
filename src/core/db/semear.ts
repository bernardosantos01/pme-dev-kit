import { sql } from "drizzle-orm";
import type { Db } from ".";
import { utilizadores } from "./schema";
import { pessoas } from "@/modules/pessoas/schema";

type Pessoa = {
  chave: string;
  nome: string;
  email: string;
  perfil: string | null;
  cargo: string;
  departamento: string;
  gestor?: string;
  extra?: Record<string, unknown>;
};

/** Equipa de demonstração: um administrador, RH, financeiro, dois gestores e colaboradores. */
export const EQUIPA_DEMO: Pessoa[] = [
  { chave: "admin", nome: "Marta Admin", email: "admin@exemplo.pt", perfil: "admin", cargo: "Diretora geral", departamento: "Direção" },
  { chave: "rh", nome: "Rita Sousa", email: "rita@exemplo.pt", perfil: "rh", cargo: "Técnica de RH", departamento: "Recursos Humanos", gestor: "admin" },
  { chave: "fin", nome: "Fernando Lopes", email: "fernando@exemplo.pt", perfil: "financeiro", cargo: "Contabilista", departamento: "Financeiro", gestor: "admin" },
  { chave: "g1", nome: "Gonçalo Pereira", email: "goncalo@exemplo.pt", perfil: "gestor", cargo: "Chefe de operações", departamento: "Operações", gestor: "admin" },
  { chave: "g2", nome: "Inês Martins", email: "ines@exemplo.pt", perfil: "gestor", cargo: "Chefe comercial", departamento: "Comercial", gestor: "admin" },
  { chave: "c1", nome: "Ana Costa", email: "ana@exemplo.pt", perfil: "colaborador", cargo: "Técnica", departamento: "Operações", gestor: "g1" },
  { chave: "c2", nome: "Bruno Silva", email: "bruno@exemplo.pt", perfil: "colaborador", cargo: "Técnico", departamento: "Operações", gestor: "g1" },
  { chave: "c3", nome: "Carla Nunes", email: "carla@exemplo.pt", perfil: "colaborador", cargo: "Comercial", departamento: "Comercial", gestor: "g2" },
  { chave: "c4", nome: "Diogo Ramos", email: "diogo@exemplo.pt", perfil: "colaborador", cargo: "Comercial", departamento: "Comercial", gestor: "g2" },
  { chave: "c5", nome: "Eva Ferreira", email: "eva@exemplo.pt", perfil: null, cargo: "Estagiária", departamento: "Operações", gestor: "g1" },
];

/** Apaga tudo e cria a equipa de demonstração. Devolve os ids por chave. */
export async function semear(db: Db, perfisValidos: string[], equipa: Pessoa[] = EQUIPA_DEMO) {
  await db.execute(sql`truncate historico, notificacoes, presencas, despesas, pedidos_ferias, pessoas, utilizadores restart identity cascade`);
  const ids: Record<string, { pessoaId: string; utilizadorId: string | null }> = {};
  for (const p of equipa) {
    const perfil = p.perfil && perfisValidos.includes(p.perfil) ? p.perfil : p.perfil ? perfisValidos.at(-1)! : null;
    let utilizadorId: string | null = null;
    if (perfil) {
      const [u] = await db.insert(utilizadores).values({ email: p.email, nome: p.nome, perfil }).returning();
      utilizadorId = u.id;
    }
    const [row] = await db
      .insert(pessoas)
      .values({
        nome: p.nome,
        email: p.email,
        cargo: p.cargo,
        departamento: p.departamento,
        gestorId: p.gestor ? ids[p.gestor].pessoaId : null,
        dataAdmissao: "2022-03-01",
        utilizadorId,
        extra: p.extra ?? {},
      })
      .returning();
    ids[p.chave] = { pessoaId: row.id, utilizadorId };
  }
  return ids;
}
