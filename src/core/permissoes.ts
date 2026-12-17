/** Todas as permissões que os módulos do kit conhecem. Um perfil é uma lista destas. */
export const TODAS_PERMISSOES = [
  "pessoas.ver",
  "pessoas.editar",
  "ferias.pedir",
  "ferias.ver_mapa",
  "ferias.aprovar_equipa",
  "ferias.aprovar_todos",
  "despesas.registar",
  "despesas.aprovar_equipa",
  "despesas.aprovar_todos",
  "despesas.pagar",
  "historico.ver",
  "admin.utilizadores",
] as const;

export type Permissao = (typeof TODAS_PERMISSOES)[number];

/** Perfis base que um cliente pode reutilizar ou alterar na sua configuração. */
export const PERFIS_BASE = {
  admin: { nome: "Administrador", permissoes: [...TODAS_PERMISSOES] },
  rh: {
    nome: "Recursos Humanos",
    permissoes: [
      "pessoas.ver",
      "pessoas.editar",
      "ferias.pedir",
      "ferias.ver_mapa",
      "ferias.aprovar_todos",
      "despesas.registar",
      "historico.ver",
    ],
  },
  financeiro: {
    nome: "Financeiro",
    permissoes: [
      "pessoas.ver",
      "ferias.pedir",
      "ferias.ver_mapa",
      "despesas.registar",
      "despesas.aprovar_todos",
      "despesas.pagar",
    ],
  },
  gestor: {
    nome: "Gestor de equipa",
    permissoes: [
      "pessoas.ver",
      "ferias.pedir",
      "ferias.ver_mapa",
      "ferias.aprovar_equipa",
      "despesas.registar",
      "despesas.aprovar_equipa",
    ],
  },
  colaborador: {
    nome: "Colaborador",
    permissoes: ["pessoas.ver", "ferias.pedir", "ferias.ver_mapa", "despesas.registar"],
  },
} satisfies Record<string, { nome: string; permissoes: Permissao[] }>;
