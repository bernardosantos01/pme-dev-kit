/** Erros de negócio: a camada de ações transforma-os em mensagens para o utilizador. */
export class ErroApp extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = new.target.name;
  }
}

export class ErroValidacao extends ErroApp {
  constructor(
    mensagem: string,
    public campos: Record<string, string> = {},
  ) {
    super(mensagem);
  }
}

export class ErroPermissao extends ErroApp {
  constructor(mensagem = "Não tem permissão para esta ação.") {
    super(mensagem);
  }
}

export class ErroNaoEncontrado extends ErroApp {
  constructor(mensagem = "O registo não existe ou foi removido.") {
    super(mensagem);
  }
}

/** Outra pessoa alterou o registo depois de o ter aberto. */
export class ErroConflito extends ErroApp {
  constructor(
    public info: { versaoAtual: number; alteradoPor: string | null; alteradoEm: string; atual: Record<string, unknown> },
  ) {
    super(
      `${info.alteradoPor ?? "Outra pessoa"} alterou este registo entretanto. Reveja os valores atuais antes de gravar.`,
    );
  }
}

export type Resultado<T = undefined> =
  | { ok: true; dados: T }
  | {
      ok: false;
      erro: string;
      campos?: Record<string, string>;
      conflito?: ErroConflito["info"];
    };

/** Corre a função e converte erros de negócio num resultado serializável para o browser. */
export async function comoResultado<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
  try {
    return { ok: true, dados: await fn() };
  } catch (e) {
    if (e instanceof ErroConflito) return { ok: false, erro: e.message, conflito: e.info };
    if (e instanceof ErroValidacao) return { ok: false, erro: e.message, campos: e.campos };
    if (e instanceof ErroApp) return { ok: false, erro: e.message };
    const pg = violacaoPostgres(e);
    if (pg) return { ok: false, erro: pg };
    console.error(e);
    return { ok: false, erro: "Ocorreu um erro inesperado. Tente novamente." };
  }
}

/** Traduz violações de restrições da base de dados que podem acontecer em pedidos simultâneos. */
export function violacaoPostgres(e: unknown): string | null {
  const err = (e as { cause?: { code?: string; constraint_name?: string } })?.cause ?? (e as { code?: string; constraint_name?: string });
  if (err?.code === "23P01" && err.constraint_name === "pedidos_ferias_sem_sobreposicao")
    return "Já existe um pedido ativo que se sobrepõe a estas datas.";
  if (err?.code === "23505") return "Já existe um registo com estes dados (valor repetido).";
  return null;
}
