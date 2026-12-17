"use server";

import { refresh } from "next/cache";
import { exigirContexto } from "@/core/auth/sessao";
import { comoResultado } from "@/core/erros";
import { cancelarFerias, decidirFerias, pedirFerias } from "./service";

export async function acaoPedirFerias(dados: Record<string, string>) {
  const ctx = await exigirContexto();
  const r = await comoResultado(async () => (await pedirFerias(ctx, dados)).diasUteis);
  if (r.ok) refresh();
  return r;
}

export async function acaoDecidirFerias(id: string, versao: number, decisao: "aprovado" | "rejeitado", comentario?: string) {
  const ctx = await exigirContexto();
  const r = await comoResultado(async () => (await decidirFerias(ctx, id, versao, decisao, comentario)).estado);
  if (r.ok) refresh();
  return r;
}

export async function acaoCancelarFerias(id: string, versao: number) {
  const ctx = await exigirContexto();
  const r = await comoResultado(async () => (await cancelarFerias(ctx, id, versao)).estado);
  if (r.ok) refresh();
  return r;
}
