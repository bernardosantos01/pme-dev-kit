import { EventEmitter } from "node:events";
import postgres from "postgres";
import { CANAL_ALTERACOES, type EventoAlteracao } from "@/core/alteracoes";
import { CANAL_NOTIFICACOES } from "@/core/notificacoes";
import { CANAL_PRESENCAS } from "@/core/presenca";

export type EventoTempoReal =
  | ({ tipo: "alteracao" } & EventoAlteracao)
  | { tipo: "notificacao"; utilizadores: string[] }
  | { tipo: "presenca"; recurso: string };

/**
 * Uma única ligação LISTEN por instância da aplicação, partilhada por todos os browsers ligados.
 * Como os avisos passam pelo PostgreSQL, várias instâncias atrás de um balanceador recebem todas
 * os mesmos eventos: é isto que permite escalar horizontalmente.
 */
class Ouvinte extends EventEmitter {
  private iniciado?: Promise<void>;

  iniciar() {
    this.iniciado ??= (async () => {
      const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
      const reenviar = (tipo: string) => (payload: string) => {
        try {
          this.emit("evento", { tipo, ...JSON.parse(payload) } as EventoTempoReal);
        } catch (e) {
          console.error("Evento inválido", e);
        }
      };
      await sql.listen(CANAL_ALTERACOES, reenviar("alteracao"));
      await sql.listen(CANAL_NOTIFICACOES, reenviar("notificacao"));
      await sql.listen(CANAL_PRESENCAS, reenviar("presenca"));
    })();
    return this.iniciado;
  }
}

const g = globalThis as unknown as { __pmeOuvinte?: Ouvinte };
export function ouvinte(): Ouvinte {
  if (!g.__pmeOuvinte) {
    g.__pmeOuvinte = new Ouvinte();
    g.__pmeOuvinte.setMaxListeners(0);
  }
  return g.__pmeOuvinte;
}
