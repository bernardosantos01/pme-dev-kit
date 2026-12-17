import { CLIENTES } from "../../../clients";
import { configSchema, type ConfigCliente, type ModuloId } from "./schema";

let cache: ConfigCliente | undefined;

/** Configuração do cliente ativo, escolhido pela variável de ambiente CLIENT. Falha cedo se for inválida. */
export function config(): ConfigCliente {
  if (cache) return cache;
  const id = process.env.CLIENT ?? "demo";
  const bruto = CLIENTES[id];
  if (!bruto) throw new Error(`Cliente "${id}" não existe em clients/index.ts`);
  const r = configSchema.safeParse(bruto);
  if (!r.success) {
    throw new Error(`Configuração inválida do cliente "${id}":\n${r.error.issues.map((i) => `- ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  if (!r.data.perfis[r.data.perfilPorOmissao]) throw new Error(`perfilPorOmissao "${r.data.perfilPorOmissao}" não existe em perfis`);
  cache = r.data;
  return cache;
}

export function moduloAtivo(id: ModuloId): boolean {
  return config().modulos.includes(id);
}

/** Só para testes: troca a configuração ativa. */
export function definirConfigParaTestes(c: ConfigCliente | undefined) {
  cache = c;
}
