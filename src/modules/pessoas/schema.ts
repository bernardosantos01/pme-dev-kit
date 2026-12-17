import { type AnyPgColumn, boolean, date, integer, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { colunasBase } from "@/core/db/colunas";
import { utilizadores } from "@/core/db/schema";

export const pessoas = pgTable("pessoas", {
  ...colunasBase,
  numero: integer("numero").generatedAlwaysAsIdentity().notNull().unique(),
  nome: text("nome").notNull(),
  email: text("email").notNull().unique(),
  telefone: text("telefone"),
  cargo: text("cargo"),
  departamento: text("departamento"),
  gestorId: uuid("gestor_id").references((): AnyPgColumn => pessoas.id),
  dataAdmissao: date("data_admissao"),
  /** Dias de férias por ano; vazio = valor da configuração do cliente. */
  diasFeriasAno: integer("dias_ferias_ano"),
  /** Conta de acesso à plataforma (opcional: nem todos os colaboradores entram). */
  utilizadorId: uuid("utilizador_id").unique().references(() => utilizadores.id),
  /** Campos próprios do cliente, validados pela configuração. */
  extra: jsonb("extra").$type<Record<string, unknown>>().notNull().default({}),
  ativo: boolean("ativo").notNull().default(true),
});
