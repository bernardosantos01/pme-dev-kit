/**
 * Corre antes do servidor em cada arranque (ver app_command_line no Terraform):
 * aplica migrações pendentes e, só em modo demonstração, cria a equipa de exemplo se a base estiver vazia.
 * Empacotado com esbuild para arranque.js, para correr sem dependências de desenvolvimento.
 */
import { sql } from "drizzle-orm";
import { config } from "../src/core/config";
import { ligacao } from "../src/core/db";
import { migrar } from "../src/core/db/migrar";
import { semear } from "../src/core/db/semear";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não está definido");
  const c = config(); // falha já se a configuração do cliente for inválida
  await migrar(url);
  console.log(`[arranque] migrações aplicadas (cliente "${c.id}")`);
  if (process.env.DEMO_LOGIN === "true") {
    const { db, cliente } = ligacao();
    const [r] = await db.execute<{ n: number }>(sql`select count(*)::int n from utilizadores`);
    if (r.n === 0) {
      await semear(db, Object.keys(c.perfis));
      console.log("[arranque] base vazia: dados de demonstração criados");
    }
    await cliente.end();
  }
}

main().catch((e) => {
  console.error("[arranque] falhou:", e);
  process.exit(1);
});
