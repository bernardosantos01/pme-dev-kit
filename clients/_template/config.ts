import { definirCliente } from "@/core/config/schema";
import { PERFIS_BASE } from "@/core/permissoes";

/**
 * Ponto de partida para um cliente novo.
 * 1. Copie esta pasta para clients/<id-do-cliente>/
 * 2. Preencha os valores abaixo
 * 3. Acrescente o cliente em clients/index.ts
 * 4. Arranque com CLIENT=<id-do-cliente>
 */
export default definirCliente({
  id: "template",
  nome: "Nome da empresa",
  tema: { nomeAplicacao: "Plataforma interna", corPrimaria: "#2563eb" },
  modulos: ["pessoas", "ferias", "despesas"],
  perfis: PERFIS_BASE,
  perfilPorOmissao: "colaborador",
  despesas: { categorias: ["Deslocações", "Refeições", "Material", "Outros"], limiteGestorCentimos: 50000 },
});
