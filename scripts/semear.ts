import { config } from "../src/core/config";
import { ligacao } from "../src/core/db";
import { semear } from "../src/core/db/semear";

async function main() {
  const { db, cliente } = ligacao();
  const perfis = Object.keys(config().perfis);
  await semear(db, perfis);
  console.log(`Dados de demonstração criados para o cliente "${config().id}" (perfis: ${perfis.join(", ")}).`);
  await cliente.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
