import { definirCliente } from "@/core/config/schema";
import { PERFIS_BASE } from "@/core/permissoes";

/** Cliente de demonstração: empresa de serviços com os três módulos. */
export default definirCliente({
  id: "demo",
  nome: "Exemplo Serviços, Lda.",
  tema: { nomeAplicacao: "Exemplo · Portal interno", corPrimaria: "#2563eb" },
  modulos: ["pessoas", "ferias", "despesas"],
  perfis: PERFIS_BASE,
  perfilPorOmissao: "colaborador",
  camposExtra: {
    pessoas: [
      { chave: "nif", rotulo: "NIF", tipo: "texto", obrigatorio: false },
      { chave: "contrato", rotulo: "Tipo de contrato", tipo: "opcao", opcoes: ["Sem termo", "A termo", "Estágio"], naLista: true },
    ],
  },
  ferias: { diasPorAno: 22, feriadosMunicipais: ["06-13"] },
  despesas: {
    categorias: ["Deslocações", "Refeições", "Alojamento", "Material", "Formação", "Outros"],
    limiteGestorCentimos: 50000,
  },
  notificacoes: {
    canais: [
      { tipo: "email", de: "portal@exemplo.pt" },
      { tipo: "webhook", nome: "Canal RH", urlEnv: "WEBHOOK_RH_URL", formato: "teams", eventos: ["ferias.pedido"] },
    ],
  },
});
