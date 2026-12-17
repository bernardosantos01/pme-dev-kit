/**
 * Simula muitos utilizadores a trabalhar ao mesmo tempo e verifica, no fim, que nada se perdeu.
 *
 *   npm run simular -- --utilizadores 60 --segundos 20
 *
 * ATENÇÃO: apaga os dados e cria uma equipa grande de teste. Use uma base de dados de desenvolvimento.
 * Usa a mesma camada de serviço que a interface (permissões, validação, histórico, bloqueios).
 */
import { and, eq, sql } from "drizzle-orm";
import { contextoDeUtilizador } from "../src/core/auth/contexto-db";
import { config } from "../src/core/config";
import type { Contexto } from "../src/core/contexto";
import { ligacao } from "../src/core/db";
import { historico } from "../src/core/db/schema";
import { EQUIPA_DEMO, semear } from "../src/core/db/semear";
import { ErroApp, ErroConflito } from "../src/core/erros";
import { decidirDespesa, registarDespesa } from "../src/modules/despesas/service";
import { decidirFerias, pedirFerias, pedidosParaDecidir } from "../src/modules/ferias/service";
import { pessoas } from "../src/modules/pessoas/schema";
import { atualizarPessoa, obterPessoa } from "../src/modules/pessoas/service";

// Não enviar milhares de emails durante a simulação.
delete process.env.SMTP_URL;

const arg = (n: string, d: number) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const N = arg("utilizadores", 50);
const SEGUNDOS = arg("segundos", 15);
const aleatorio = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)];

type Estat = { ok: number; conflitos: number; recusados: number; erros: number; tempos: number[] };
const est: Record<string, Estat> = {};

async function medir(nome: string, f: () => Promise<unknown>): Promise<"ok" | "conflito" | "outro"> {
  const e = (est[nome] ??= { ok: 0, conflitos: 0, recusados: 0, erros: 0, tempos: [] });
  const t = performance.now();
  try {
    await f();
    e.ok++;
    return "ok";
  } catch (x) {
    if (x instanceof ErroConflito) {
      e.conflitos++;
      return "conflito";
    }
    if (x instanceof ErroApp || (x as { cause?: { code?: string } })?.cause?.code === "23P01") e.recusados++;
    else {
      e.erros++;
      if (e.erros < 3) console.error(nome, x);
    }
    return "outro";
  } finally {
    e.tempos.push(performance.now() - t);
  }
}

/** Edita uma ficha "quente" (todos mexem nas mesmas 3). Em conflito, volta a ler e tenta de novo, como uma pessoa faria. */
async function editarFicha(ctx: Contexto, alvos: string[]) {
  const id = aleatorio(alvos);
  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const p = await obterPessoa(ctx, id);
    const r = await medir("editar ficha", () =>
      atualizarPessoa(ctx, id, p.versao, { nome: p.nome, email: p.email, telefone: `9${Math.floor(Math.random() * 1e8)}`, extra: p.extra }),
    );
    if (r !== "conflito") return;
  }
}

async function main() {
  const { db, cliente } = ligacao();
  const perfis = Object.keys(config().perfis);

  // Equipa de demonstração + N colaboradores repartidos pelos dois gestores.
  const extra = Array.from({ length: N }, (_, i) => ({
    chave: `v${i}`,
    nome: `Utilizador Virtual ${String(i + 1).padStart(3, "0")}`,
    email: `virtual${i + 1}@exemplo.pt`,
    perfil: "colaborador",
    cargo: "Técnico",
    departamento: i % 2 ? "Operações" : "Comercial",
    gestor: i % 2 ? "g1" : "g2",
  }));
  console.log(`A preparar ${EQUIPA_DEMO.length + N} pessoas…`);
  const ids = await semear(db, perfis, [...EQUIPA_DEMO, ...extra]);

  const ctxs = await Promise.all(Object.values(ids).filter((x) => x.utilizadorId).map(async (x) => (await db.select({ email: pessoas.email }).from(pessoas).where(eq(pessoas.id, x.pessoaId)))[0].email));
  const contextos = (await Promise.all(ctxs.map((e) => contextoDeUtilizador(e)))).filter(Boolean) as Contexto[];
  const editores = contextos.filter((c) => c.permissoes.has("pessoas.editar"));
  const aprovadores = contextos.filter((c) => c.permissoes.has("ferias.aprovar_equipa") || c.permissoes.has("ferias.aprovar_todos"));
  const fichasQuentes = [ids.c1.pessoaId, ids.c2.pessoaId, ids.c3.pessoaId];

  console.log(`${contextos.length} utilizadores ativos durante ${SEGUNDOS}s (pool de ${process.env.DATABASE_POOL ?? 10} ligações)…`);
  const fim = Date.now() + SEGUNDOS * 1000;
  const segundas = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2027, 0, 4) + i * 7 * 86_400_000).toISOString().slice(0, 10));

  async function utilizador(ctx: Contexto) {
    while (Date.now() < fim) {
      const r = Math.random();
      if (ctx.utilizador.perfil === "colaborador") {
        if (r < 0.5) {
          const s = aleatorio(segundas);
          const f = new Date(Date.parse(s) + Math.floor(Math.random() * 5) * 86_400_000).toISOString().slice(0, 10);
          await medir("pedir férias", () => pedirFerias(ctx, { tipo: "Férias", inicio: s, fim: f }));
        } else {
          await medir("submeter despesa", () =>
            registarDespesa(ctx, { data: "2026-12-01", categoria: "Refeições", descricao: "Almoço de trabalho", valor: (5 + Math.random() * 60).toFixed(2).replace(".", ",") }),
          );
        }
      } else if (aprovadores.includes(ctx) && r < 0.6) {
        const pendentes = await pedidosParaDecidir(ctx);
        if (pendentes.length) {
          const p = aleatorio(pendentes.slice(0, 5)); // vários aprovadores escolhem os mesmos primeiros: há corridas de propósito
          await medir("decidir férias", () => decidirFerias(ctx, p.id, p.versao, Math.random() < 0.8 ? "aprovado" : "rejeitado"));
        }
      } else if (editores.includes(ctx)) {
        await editarFicha(ctx, fichasQuentes);
      } else if (ctx.permissoes.has("despesas.aprovar_todos")) {
        const [d] = await db.execute<{ id: string; versao: number }>(sql`select id, versao from despesas where estado = 'submetida' order by random() limit 1`);
        if (d) await medir("decidir despesa", () => decidirDespesa(ctx, d.id, d.versao, "aprovada"));
      }
      await new Promise((ok) => setTimeout(ok, 20 + Math.random() * 80)); // tempo de "pensar"
    }
  }

  const inicio = performance.now();
  await Promise.all(contextos.map(utilizador));
  const duracao = (performance.now() - inicio) / 1000;

  // ---------- Resultados ----------
  const pct = (l: number[], p: number) => l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor((l.length * p) / 100))]?.toFixed(0) ?? "-";
  const total = Object.values(est).reduce((t, e) => t + e.ok + e.conflitos + e.recusados + e.erros, 0);
  console.log(`\n${total} operações em ${duracao.toFixed(1)}s (${(total / duracao).toFixed(0)} por segundo)\n`);
  console.table(
    Object.fromEntries(
      Object.entries(est).map(([k, e]) => [
        k,
        { ok: e.ok, "conflitos detetados": e.conflitos, "recusados pela regra": e.recusados, erros: e.erros, "p50 ms": pct(e.tempos, 50), "p95 ms": pct(e.tempos, 95) },
      ]),
    ),
  );

  // ---------- Verificações ----------
  const falhas: string[] = [];

  // 1. Nenhuma alteração perdida: a versão de cada ficha = 1 + número de alterações no histórico.
  for (const id of fichasQuentes) {
    const [p] = await db.select({ versao: pessoas.versao, nome: pessoas.nome }).from(pessoas).where(eq(pessoas.id, id));
    const [h] = await db.select({ n: sql<number>`count(*)::int` }).from(historico).where(and(eq(historico.registoId, id), eq(historico.acao, "editar")));
    if (p.versao !== 1 + h.n) falhas.push(`${p.nome}: versão ${p.versao} mas ${h.n} alterações no histórico`);
  }
  // 2. Nenhum saldo ultrapassado.
  const excedidos = await db.execute(sql`
    select p.nome, sum(f.dias_uteis) dias from pedidos_ferias f join pessoas p on p.id = f.pessoa_id
    where f.estado in ('pendente','aprovado') and f.tipo = 'Férias'
    group by p.id, p.nome, p.dias_ferias_ano, extract(year from f.inicio)
    having sum(f.dias_uteis) > coalesce(p.dias_ferias_ano, ${config().ferias.diasPorAno})`);
  if (excedidos.length) falhas.push(`${excedidos.length} pessoas com saldo ultrapassado`);
  // 3. Nenhum pedido ativo sobreposto.
  const [sob] = await db.execute<{ n: number }>(sql`
    select count(*)::int n from pedidos_ferias a join pedidos_ferias b on a.pessoa_id = b.pessoa_id and a.id < b.id
    where a.estado in ('pendente','aprovado') and b.estado in ('pendente','aprovado') and daterange(a.inicio, a.fim, '[]') && daterange(b.inicio, b.fim, '[]')`);
  if (sob.n > 0) falhas.push(`${sob.n} pedidos sobrepostos`);
  // 4. Cada pedido decidido tem exatamente uma decisão no histórico (nunca duas pessoas a decidir o mesmo).
  const [dup] = await db.execute<{ n: number }>(sql`
    select count(*)::int n from (select registo_id from historico where tabela = 'pedidos_ferias' and acao in ('aprovar','rejeitar') group by registo_id having count(*) <> 1) x`);
  if (dup.n > 0) falhas.push(`${dup.n} pedidos com mais do que uma decisão`);
  const [semHist] = await db.execute<{ n: number }>(sql`
    select count(*)::int n from pedidos_ferias f where f.estado in ('aprovado','rejeitado')
    and not exists (select 1 from historico h where h.registo_id = f.id and h.acao in ('aprovar','rejeitar'))`);
  if (semHist.n > 0) falhas.push(`${semHist.n} decisões sem registo no histórico`);

  console.log(
    falhas.length
      ? `\nFALHOU:\n- ${falhas.join("\n- ")}`
      : "\nVerificações: nenhuma alteração perdida, nenhum saldo ultrapassado, nenhum pedido sobreposto, cada decisão tomada uma única vez e registada no histórico.",
  );
  await cliente.end();
  process.exit(falhas.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
