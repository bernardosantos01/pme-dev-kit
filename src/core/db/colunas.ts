import { integer, timestamp, uuid } from "drizzle-orm/pg-core";

/** Colunas que todas as tabelas de negócio têm: datas, autoria e versão para bloqueio otimista. */
export const colunasBase = {
  id: uuid("id").primaryKey().defaultRandom(),
  versao: integer("versao").notNull().default(1),
  criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid("criado_por"),
  atualizadoPor: uuid("atualizado_por"),
};
