import { date, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { colunasBase } from "@/core/db/colunas";
import { utilizadores } from "@/core/db/schema";
import { pessoas } from "@/modules/pessoas/schema";

export const ESTADOS_FERIAS = ["pendente", "aprovado", "rejeitado", "cancelado"] as const;
export type EstadoFerias = (typeof ESTADOS_FERIAS)[number];

export const pedidosFerias = pgTable(
  "pedidos_ferias",
  {
    ...colunasBase,
    pessoaId: uuid("pessoa_id").notNull().references(() => pessoas.id),
    tipo: text("tipo").notNull(),
    inicio: date("inicio").notNull(),
    fim: date("fim").notNull(),
    diasUteis: integer("dias_uteis").notNull(),
    estado: text("estado").$type<EstadoFerias>().notNull().default("pendente"),
    observacoes: text("observacoes"),
    decididoPor: uuid("decidido_por").references(() => utilizadores.id),
    decididoEm: timestamp("decidido_em", { withTimezone: true }),
    comentarioDecisao: text("comentario_decisao"),
  },
  (t) => [index("pedidos_ferias_pessoa_idx").on(t.pessoaId, t.inicio), index("pedidos_ferias_estado_idx").on(t.estado)],
);
