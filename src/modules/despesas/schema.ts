import { date, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { colunasBase } from "@/core/db/colunas";
import { utilizadores } from "@/core/db/schema";
import { pessoas } from "@/modules/pessoas/schema";

export const ESTADOS_DESPESA = ["submetida", "aprovada", "rejeitada", "paga"] as const;
export type EstadoDespesa = (typeof ESTADOS_DESPESA)[number];

export const despesas = pgTable(
  "despesas",
  {
    ...colunasBase,
    pessoaId: uuid("pessoa_id").notNull().references(() => pessoas.id),
    data: date("data").notNull(),
    categoria: text("categoria").notNull(),
    descricao: text("descricao").notNull(),
    /** Valor em cêntimos, para evitar erros de arredondamento. */
    valorCentimos: integer("valor_centimos").notNull(),
    estado: text("estado").$type<EstadoDespesa>().notNull().default("submetida"),
    decididoPor: uuid("decidido_por").references(() => utilizadores.id),
    decididoEm: timestamp("decidido_em", { withTimezone: true }),
    comentarioDecisao: text("comentario_decisao"),
    pagaEm: timestamp("paga_em", { withTimezone: true }),
  },
  (t) => [index("despesas_pessoa_idx").on(t.pessoaId, t.data), index("despesas_estado_idx").on(t.estado)],
);
