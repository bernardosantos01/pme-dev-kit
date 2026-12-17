import { afterAll, beforeEach } from "vitest";
import { contextoDeUtilizador } from "@/core/auth/contexto-db";
import { config } from "@/core/config";
import { ligacao } from "@/core/db";
import { semear } from "@/core/db/semear";
import { migrar } from "@/core/db/migrar";

export let ids: Awaited<ReturnType<typeof semear>>;

let migrado = false;
beforeEach(async () => {
  if (!migrado) {
    await migrar(process.env.DATABASE_URL!);
    migrado = true;
  }
  ids = await semear(ligacao().db, Object.keys(config().perfis));
});

afterAll(async () => {
  await ligacao().cliente.end();
});

export async function ctx(email: string) {
  const c = await contextoDeUtilizador(email);
  if (!c) throw new Error(`Sem utilizador ${email}`);
  return c;
}
