import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/** Aplica as migrações da pasta drizzle/ à base de dados indicada. */
export async function migrar(url: string) {
  const cliente = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(cliente), { migrationsFolder: "./drizzle" });
  } finally {
    await cliente.end();
  }
}
