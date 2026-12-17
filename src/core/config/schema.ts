import { z } from "zod";
import { TODAS_PERMISSOES, type Permissao } from "@/core/permissoes";

/** Identificadores dos módulos que existem no kit. */
export const MODULOS = ["pessoas", "ferias", "despesas"] as const;
export type ModuloId = (typeof MODULOS)[number];

const campoExtra = z.object({
  chave: z.string().regex(/^[a-z][a-zA-Z0-9_]*$/, "Use letras e números, a começar por minúscula"),
  rotulo: z.string().min(1),
  tipo: z.enum(["texto", "numero", "data", "opcao"]),
  opcoes: z.array(z.string()).optional(),
  obrigatorio: z.boolean().default(false),
  /** Mostrar como coluna nas listas. */
  naLista: z.boolean().default(false),
});
export type CampoExtra = z.infer<typeof campoExtra>;

const permissao = z.custom<Permissao>(
  (v) => typeof v === "string" && (TODAS_PERMISSOES as readonly string[]).includes(v),
  "Permissão desconhecida",
);

const canalNotificacao = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("email"), de: z.email() }),
  z.object({
    tipo: z.literal("webhook"),
    nome: z.string(),
    /** Nome da variável de ambiente que tem o URL (nunca o URL no código). */
    urlEnv: z.string(),
    formato: z.enum(["teams", "slack", "generico"]),
    eventos: z.array(z.string()).default([]),
  }),
]);

export const configSchema = z.object({
  id: z.string(),
  nome: z.string(),
  tema: z.object({
    nomeAplicacao: z.string(),
    /** Cor principal em hexadecimal, usada em botões, ligações e realces. */
    corPrimaria: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    logotipo: z.string().optional(),
  }),
  modulos: z.array(z.enum(MODULOS)).min(1),
  /** Nomes que o cliente usa para cada conceito. */
  termos: z
    .object({
      pessoas: z.string().default("Pessoas"),
      pessoa: z.string().default("Pessoa"),
      ferias: z.string().default("Férias"),
      despesas: z.string().default("Despesas"),
      departamento: z.string().default("Departamento"),
    })
    .default({
      pessoas: "Pessoas",
      pessoa: "Pessoa",
      ferias: "Férias",
      despesas: "Despesas",
      departamento: "Departamento",
    }),
  perfis: z.record(z.string(), z.object({ nome: z.string(), permissoes: z.array(permissao) })),
  perfilPorOmissao: z.string(),
  camposExtra: z
    .object({ pessoas: z.array(campoExtra).default([]) })
    .default({ pessoas: [] }),
  ferias: z
    .object({
      diasPorAno: z.number().int().min(0).default(22),
      /** Feriados municipais no formato MM-DD. */
      feriadosMunicipais: z.array(z.string().regex(/^\d{2}-\d{2}$/)).default([]),
      carnavalFeriado: z.boolean().default(false),
      tipos: z.array(z.string()).default(["Férias", "Falta justificada", "Formação"]),
      /** Só estes tipos descontam no saldo de férias. */
      tiposQueDescontam: z.array(z.string()).default(["Férias"]),
    })
    .default({
      diasPorAno: 22,
      feriadosMunicipais: [],
      carnavalFeriado: false,
      tipos: ["Férias", "Falta justificada", "Formação"],
      tiposQueDescontam: ["Férias"],
    }),
  despesas: z
    .object({
      categorias: z.array(z.string()).min(1),
      /** Até este valor (em cêntimos) o gestor direto aprova; acima, só quem tem despesas.aprovar_todos. */
      limiteGestorCentimos: z.number().int().min(0),
      moeda: z.string().default("EUR"),
    })
    .default({ categorias: ["Outros"], limiteGestorCentimos: 50000, moeda: "EUR" }),
  notificacoes: z.object({ canais: z.array(canalNotificacao).default([]) }).default({ canais: [] }),
});

export type ConfigCliente = z.infer<typeof configSchema>;
export type ConfigClienteEntrada = z.input<typeof configSchema>;

/** Ajuda a escrever a configuração com autocompletar e verificação de tipos. */
export function definirCliente(config: ConfigClienteEntrada): ConfigClienteEntrada {
  return config;
}
