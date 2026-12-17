"use server";

import { refresh } from "next/cache";
import { signIn, signOut } from "./auth/auth";
import { exigirContexto } from "./auth/sessao";
import { marcarTodasLidas } from "./notificacoes";

export async function marcarNotificacoesLidas() {
  const ctx = await exigirContexto();
  await marcarTodasLidas(ctx);
  refresh();
}

export async function entrarDemo(email: string) {
  await signIn("demo", { email, redirectTo: "/" });
}

export async function entrarMicrosoft() {
  await signIn("microsoft-entra-id", { redirectTo: "/" });
}

export async function sair() {
  await signOut({ redirectTo: "/login" });
}
