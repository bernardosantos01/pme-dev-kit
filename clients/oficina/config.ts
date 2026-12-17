import { definirCliente } from "@/core/config/schema";
import { PERFIS_BASE } from "@/core/permissoes";

/**
 * Segundo cliente de exemplo: uma oficina sem o módulo de despesas,
 * com outros nomes, outra cor, campos próprios e feriado municipal do Porto.
 */
export default definirCliente({
  id: "oficina",
  nome: "Oficina Exemplo, Lda.",
  tema: { nomeAplicacao: "Oficina · Equipa", corPrimaria: "#c2410c" },
  modulos: ["pessoas", "ferias"],
  termos: {
    pessoas: "Equipa",
    pessoa: "Técnico",
    ferias: "Ausências",
    despesas: "Despesas",
    departamento: "Secção",
  },
  perfis: {
    admin: PERFIS_BASE.admin,
    gestor: { nome: "Chefe de oficina", permissoes: PERFIS_BASE.gestor.permissoes },
    colaborador: { nome: "Técnico", permissoes: PERFIS_BASE.colaborador.permissoes },
  },
  perfilPorOmissao: "colaborador",
  camposExtra: {
    pessoas: [
      { chave: "carta", rotulo: "Carta de condução", tipo: "opcao", opcoes: ["B", "C", "C+E"], naLista: true },
      { chave: "certificacaoAc", rotulo: "Certificação A/C válida até", tipo: "data" },
    ],
  },
  ferias: {
    diasPorAno: 25,
    feriadosMunicipais: ["06-24"],
    tipos: ["Férias", "Baixa médica", "Falta justificada"],
    tiposQueDescontam: ["Férias"],
  },
});
