import { bigserial, boolean, index, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { colunasBase } from "./colunas";

export const utilizadores = pgTable("utilizadores", {
  ...colunasBase,
  email: text("email").notNull().unique(),
  nome: text("nome").notNull(),
  perfil: text("perfil").notNull(),
  /** Identificador da conta Microsoft Entra, preenchido no primeiro login Microsoft. */
  entraOid: text("entra_oid").unique(),
  ativo: boolean("ativo").notNull().default(true),
});

/** Registo de todas as alterações. Só se acrescenta: um trigger impede UPDATE e DELETE. */
export const historico = pgTable(
  "historico",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    tabela: text("tabela").notNull(),
    registoId: uuid("registo_id").notNull(),
    acao: text("acao").notNull(),
    antes: jsonb("antes"),
    depois: jsonb("depois"),
    utilizadorId: uuid("utilizador_id"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("historico_registo_idx").on(t.tabela, t.registoId), index("historico_data_idx").on(t.criadoEm)],
);

export const notificacoes = pgTable(
  "notificacoes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    utilizadorId: uuid("utilizador_id").notNull().references(() => utilizadores.id),
    evento: text("evento").notNull(),
    titulo: text("titulo").notNull(),
    texto: text("texto"),
    link: text("link"),
    lida: boolean("lida").notNull().default(false),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notificacoes_utilizador_idx").on(t.utilizadorId, t.lida)],
);

/** Quem está a ver que registo. Atualizado por batimento a cada 15 s; funciona com várias instâncias da aplicação. */
export const presencas = pgTable(
  "presencas",
  {
    utilizadorId: uuid("utilizador_id").notNull().references(() => utilizadores.id),
    recurso: text("recurso").notNull(),
    vistoEm: timestamp("visto_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.utilizadorId, t.recurso] }), index("presencas_recurso_idx").on(t.recurso)],
);
