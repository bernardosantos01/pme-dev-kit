import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import type { Contexto } from "@/core/contexto";
import { auth } from "./auth";
import { contextoDeUtilizador } from "./contexto-db";

/** Contexto do pedido atual (uma vez por pedido). Desativar alguém tem efeito imediato. */
export const contextoAtual = cache(async (): Promise<Contexto | null> => {
  await connection(); // a sessão é sempre por pedido, nunca pré-renderizada
  const s = await auth();
  if (!s?.user?.email) return null;
  return contextoDeUtilizador(s.user.email);
});

export async function exigirContexto(): Promise<Contexto> {
  const c = await contextoAtual();
  if (!c) redirect("/login");
  return c;
}
