import { notFound } from "next/navigation";
import { config, moduloAtivo } from "./config";
import type { ModuloId } from "./config/schema";
import { tem, type Contexto } from "./contexto";
import type { Permissao } from "./permissoes";

export type EntradaMenu = { href: string; rotulo: string; permissoes: Permissao[] };

/**
 * Cada módulo declara as suas entradas de menu e as permissões que dão acesso.
 * Os nomes vêm dos termos configurados pelo cliente.
 */
function menuDosModulos(): Record<ModuloId, { titulo: string; entradas: EntradaMenu[] }> {
  const t = config().termos;
  return {
    pessoas: {
      titulo: t.pessoas,
      entradas: [{ href: "/pessoas", rotulo: t.pessoas, permissoes: ["pessoas.ver"] }],
    },
    ferias: {
      titulo: t.ferias,
      entradas: [
        { href: "/ferias", rotulo: `As minhas ${t.ferias.toLowerCase()}`, permissoes: ["ferias.pedir"] },
        { href: "/ferias/aprovacoes", rotulo: "Aprovações", permissoes: ["ferias.aprovar_equipa", "ferias.aprovar_todos"] },
        { href: "/ferias/mapa", rotulo: "Mapa da equipa", permissoes: ["ferias.ver_mapa"] },
      ],
    },
    despesas: {
      titulo: t.despesas,
      entradas: [
        { href: "/despesas", rotulo: `As minhas ${t.despesas.toLowerCase()}`, permissoes: ["despesas.registar"] },
        { href: "/despesas/aprovacoes", rotulo: "Aprovar e pagar", permissoes: ["despesas.aprovar_equipa", "despesas.aprovar_todos", "despesas.pagar"] },
      ],
    },
  };
}

/** Menu visível para este utilizador: só módulos ativos no cliente e entradas que pode usar. */
export function menu(ctx: Contexto) {
  const m = menuDosModulos();
  const grupos = config()
    .modulos.map((id) => ({ ...m[id], entradas: m[id].entradas.filter((e) => e.permissoes.some((p) => tem(ctx, p))) }))
    .filter((g) => g.entradas.length > 0);
  if (tem(ctx, "historico.ver")) grupos.push({ titulo: "Administração", entradas: [{ href: "/historico", rotulo: "Histórico", permissoes: ["historico.ver"] }] });
  return grupos;
}

/** Usado no topo de cada página de módulo: um módulo desligado na configuração não existe. */
export function garantirModulo(id: ModuloId) {
  if (!moduloAtivo(id)) notFound();
}
