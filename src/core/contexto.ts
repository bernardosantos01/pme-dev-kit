import type { Permissao } from "./permissoes";
import { ErroPermissao } from "./erros";

/** Quem está a fazer a ação. Todas as funções de serviço recebem um contexto. */
export type Contexto = {
  utilizador: { id: string; nome: string; email: string; perfil: string };
  /** Ficha de pessoa ligada a este utilizador, se existir. */
  pessoaId: string | null;
  permissoes: ReadonlySet<Permissao>;
};

export function tem(ctx: Contexto, p: Permissao): boolean {
  return ctx.permissoes.has(p);
}

export function exigir(ctx: Contexto, ...p: Permissao[]): void {
  if (!p.some((x) => ctx.permissoes.has(x))) throw new ErroPermissao();
}
