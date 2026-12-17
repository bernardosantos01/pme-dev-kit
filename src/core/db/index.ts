import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as tabelas from "./todas-tabelas";

function criar() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não está definido");
  const cliente = postgres(url, { max: Number(process.env.DATABASE_POOL ?? 10), onnotice: () => {} });
  return { cliente, db: drizzle(cliente, { schema: tabelas, casing: "snake_case" }) };
}

type Ligacao = ReturnType<typeof criar>;
const g = globalThis as unknown as { __pmeDb?: Ligacao };

/** Uma ligação por processo (reutilizada entre recarregamentos em desenvolvimento). */
export function ligacao(): Ligacao {
  g.__pmeDb ??= criar();
  return g.__pmeDb;
}

export const db = new Proxy({} as Ligacao["db"], {
  get: (_, prop) => Reflect.get(ligacao().db, prop),
});

export type Db = Ligacao["db"];
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
