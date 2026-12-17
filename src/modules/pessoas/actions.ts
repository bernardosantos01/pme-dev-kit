"use server";

import { refresh } from "next/cache";
import { exigirContexto } from "@/core/auth/sessao";
import { comoResultado } from "@/core/erros";
import { atualizarPessoa, criarPessoa, definirAtivo } from "./service";

export async function guardarPessoa(input: {
  id?: string;
  versao?: number;
  dados: Record<string, unknown>;
  perfil?: string | null;
  criarAcesso?: boolean;
}) {
  const ctx = await exigirContexto();
  const r = await comoResultado(async () => {
    const p = input.id
      ? await atualizarPessoa(ctx, input.id, input.versao ?? 0, input.dados, input.perfil)
      : await criarPessoa(ctx, input.dados, input.criarAcesso && input.perfil ? { perfil: input.perfil } : null);
    return { id: p.id, versao: p.versao };
  });
  if (r.ok) refresh();
  return r;
}

export async function alternarAtivo(id: string, versao: number, ativo: boolean) {
  const ctx = await exigirContexto();
  const r = await comoResultado(async () => (await definirAtivo(ctx, id, versao, ativo)).versao);
  if (r.ok) refresh();
  return r;
}
