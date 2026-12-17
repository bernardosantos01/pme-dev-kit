"use server";

import { refresh } from "next/cache";
import { exigirContexto } from "@/core/auth/sessao";
import { comoResultado } from "@/core/erros";
import { decidirDespesa, pagarDespesa, registarDespesa } from "./service";

export async function acaoRegistarDespesa(dados: Record<string, string>) {
  const ctx = await exigirContexto();
  const r = await comoResultado(async () => (await registarDespesa(ctx, dados)).id);
  if (r.ok) refresh();
  return r;
}

export async function acaoDecidirDespesa(id: string, versao: number, decisao: "aprovada" | "rejeitada", comentario?: string) {
  const ctx = await exigirContexto();
  const r = await comoResultado(async () => (await decidirDespesa(ctx, id, versao, decisao, comentario)).estado);
  if (r.ok) refresh();
  return r;
}

export async function acaoPagarDespesa(id: string, versao: number) {
  const ctx = await exigirContexto();
  const r = await comoResultado(async () => (await pagarDespesa(ctx, id, versao)).estado);
  if (r.ok) refresh();
  return r;
}
