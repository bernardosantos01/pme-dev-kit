import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/core/db";
import { historico, notificacoes } from "@/core/db/schema";
import { ErroConflito, ErroPermissao, ErroValidacao } from "@/core/erros";
import { decidirDespesa, pagarDespesa, registarDespesa } from "@/modules/despesas/service";
import { decidirFerias, pedirFerias, saldo } from "@/modules/ferias/service";
import { atualizarPessoa, obterPessoa } from "@/modules/pessoas/service";
import { ctx, ids } from "./ajuda";

const base = (p: Awaited<ReturnType<typeof obterPessoa>>) => ({
  nome: p.nome,
  email: p.email,
  cargo: p.cargo ?? "",
  departamento: p.departamento ?? "",
  gestorId: p.gestorId ?? "",
  extra: p.extra,
});

describe("pessoas: bloqueio otimista e histórico", () => {
  it("quem grava com uma versão antiga recebe um conflito com o nome de quem alterou", async () => {
    const rita = await ctx("rita@exemplo.pt");
    const admin = await ctx("admin@exemplo.pt");
    const aberta = await obterPessoa(rita, ids.c1.pessoaId);

    await atualizarPessoa(admin, aberta.id, aberta.versao, { ...base(aberta), cargo: "Técnica sénior" });
    const erro = await atualizarPessoa(rita, aberta.id, aberta.versao, { ...base(aberta), telefone: "912345678" }).catch((e) => e);

    expect(erro).toBeInstanceOf(ErroConflito);
    expect((erro as ErroConflito).info.alteradoPor).toBe("Marta Admin");
    expect((erro as ErroConflito).info.atual.cargo).toBe("Técnica sénior");
    const atual = await obterPessoa(rita, aberta.id);
    expect(atual.telefone).toBeNull();
    expect(atual.versao).toBe(2);
  });

  it("guarda no histórico só os campos que mudaram e não deixa apagar o histórico", async () => {
    const rita = await ctx("rita@exemplo.pt");
    const p = await obterPessoa(rita, ids.c2.pessoaId);
    await atualizarPessoa(rita, p.id, p.versao, { ...base(p), cargo: "Técnico sénior" });
    const [h] = await db.select().from(historico).where(eq(historico.registoId, p.id));
    expect(h.acao).toBe("editar");
    expect(h.antes).toEqual({ cargo: "Técnico" });
    expect(h.depois).toEqual({ cargo: "Técnico sénior" });
    await expect(db.execute(sql`delete from historico`)).rejects.toThrow();
  });

  it("um campo numérico vazio no formulário fica vazio (não passa a 0)", async () => {
    const rita = await ctx("rita@exemplo.pt");
    const p = await obterPessoa(rita, ids.c1.pessoaId);
    const r = await atualizarPessoa(rita, p.id, p.versao, { ...base(p), diasFeriasAno: "", cargo: "X" });
    expect(r.diasFeriasAno).toBeNull();
    expect((await saldo(db, p.id, 2027)).direito).toBe(22);
  });

  it("um colaborador não pode editar fichas", async () => {
    const ana = await ctx("ana@exemplo.pt");
    const p = await obterPessoa(ana, ids.c2.pessoaId);
    await expect(atualizarPessoa(ana, p.id, p.versao, base(p))).rejects.toBeInstanceOf(ErroPermissao);
  });

  it("impede ciclos de chefias", async () => {
    const rita = await ctx("rita@exemplo.pt");
    const g1 = await obterPessoa(rita, ids.g1.pessoaId);
    const erro = await atualizarPessoa(rita, g1.id, g1.versao, { ...base(g1), gestorId: ids.c1.pessoaId }).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroValidacao);
  });

  it("valida os campos extra da configuração do cliente", async () => {
    const rita = await ctx("rita@exemplo.pt");
    const p = await obterPessoa(rita, ids.c1.pessoaId);
    const erro = await atualizarPessoa(rita, p.id, p.versao, { ...base(p), extra: { contrato: "Inventado" } }).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroValidacao);
    const ok = await atualizarPessoa(rita, p.id, p.versao, { ...base(p), extra: { contrato: "Sem termo", nif: "" } });
    expect(ok.extra).toEqual({ contrato: "Sem termo" });
  });
});

describe("férias: pedido, aprovação e regras", () => {
  it("o gestor direto aprova; outro gestor e o próprio não podem", async () => {
    const ana = await ctx("ana@exemplo.pt");
    const pedido = await pedirFerias(ana, { tipo: "Férias", inicio: "2027-08-02", fim: "2027-08-06" });
    expect(pedido.diasUteis).toBe(5);
    expect(pedido.estado).toBe("pendente");

    const avisos = await db.select().from(notificacoes).where(eq(notificacoes.utilizadorId, ids.g1.utilizadorId!));
    expect(avisos).toHaveLength(1);

    await expect(decidirFerias(ana, pedido.id, 1, "aprovado")).rejects.toBeInstanceOf(ErroPermissao);
    await expect(decidirFerias(await ctx("ines@exemplo.pt"), pedido.id, 1, "aprovado")).rejects.toBeInstanceOf(ErroPermissao);
    const d = await decidirFerias(await ctx("goncalo@exemplo.pt"), pedido.id, 1, "aprovado");
    expect(d.estado).toBe("aprovado");
    expect(await saldo(db, ids.c1.pessoaId, 2027)).toMatchObject({ direito: 22, aprovados: 5, disponiveis: 17 });
  });

  it("dois aprovadores ao mesmo tempo: só uma decisão fica", async () => {
    const ana = await ctx("ana@exemplo.pt");
    const pedido = await pedirFerias(ana, { tipo: "Férias", inicio: "2027-09-06", fim: "2027-09-07" });
    const [gestor, rh] = await Promise.all([ctx("goncalo@exemplo.pt"), ctx("rita@exemplo.pt")]);
    const r = await Promise.allSettled([
      decidirFerias(gestor, pedido.id, pedido.versao, "aprovado"),
      decidirFerias(rh, pedido.id, pedido.versao, "rejeitado"),
    ]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const falhou = r.find((x) => x.status === "rejected") as PromiseRejectedResult;
    expect(falhou.reason).toBeInstanceOf(ErroConflito);
    const n = await db.select().from(historico).where(eq(historico.registoId, pedido.id));
    expect(n).toHaveLength(2);
    expect(n.map((h) => h.acao)).toContain("pedir");
  });

  it("10 pedidos em simultâneo nunca ultrapassam o saldo", async () => {
    const ana = await ctx("ana@exemplo.pt");
    // 10 semanas diferentes de 2027, 5 dias úteis cada (segundas-feiras sem feriados)
    const segundas = ["2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01", "2027-02-15", "2027-02-22", "2027-03-01", "2027-03-08", "2027-03-15", "2027-05-03"];
    const fimDe = (d: string) => new Date(Date.parse(d) + 4 * 86_400_000).toISOString().slice(0, 10);
    const r = await Promise.allSettled(segundas.map((s) => pedirFerias(ana, { tipo: "Férias", inicio: s, fim: fimDe(s) })));
    const ok = r.filter((x) => x.status === "fulfilled").length;
    expect(ok).toBe(4); // 4 × 5 = 20 ≤ 22; o quinto pedido passaria para 25
    const s = await saldo(db, ids.c1.pessoaId, 2027);
    expect(s.pendentes).toBe(20);
    expect(s.disponiveis).toBe(2);
  });

  it("o mesmo pedido enviado 5 vezes ao mesmo tempo só é criado uma vez", async () => {
    const bruno = await ctx("bruno@exemplo.pt");
    const r = await Promise.allSettled(
      Array.from({ length: 5 }, () => pedirFerias(bruno, { tipo: "Formação", inicio: "2027-10-11", fim: "2027-10-12" })),
    );
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });

  it("recusa períodos sem dias úteis e pedidos que atravessam o ano", async () => {
    const ana = await ctx("ana@exemplo.pt");
    await expect(pedirFerias(ana, { tipo: "Férias", inicio: "2027-08-07", fim: "2027-08-08" })).rejects.toBeInstanceOf(ErroValidacao);
    await expect(pedirFerias(ana, { tipo: "Férias", inicio: "2027-12-28", fim: "2028-01-04" })).rejects.toBeInstanceOf(ErroValidacao);
  });
});

describe("despesas: limite do gestor e pagamento", () => {
  it("até ao limite aprova o gestor; o financeiro paga", async () => {
    const ana = await ctx("ana@exemplo.pt");
    const d = await registarDespesa(ana, { data: "2026-12-01", categoria: "Refeições", descricao: "Almoço com cliente", valor: "45,30" });
    expect(d.valorCentimos).toBe(4530);
    const aprovada = await decidirDespesa(await ctx("goncalo@exemplo.pt"), d.id, d.versao, "aprovada");
    const paga = await pagarDespesa(await ctx("fernando@exemplo.pt"), d.id, aprovada.versao);
    expect(paga.estado).toBe("paga");
    await expect(pagarDespesa(await ctx("goncalo@exemplo.pt"), d.id, paga.versao)).rejects.toBeInstanceOf(ErroPermissao);
  });

  it("acima do limite o gestor não aprova, mas o financeiro sim", async () => {
    const ana = await ctx("ana@exemplo.pt");
    const d = await registarDespesa(ana, { data: "2026-12-01", categoria: "Formação", descricao: "Curso de certificação", valor: "800" });
    await expect(decidirDespesa(await ctx("goncalo@exemplo.pt"), d.id, d.versao, "aprovada")).rejects.toBeInstanceOf(ErroPermissao);
    const aviso = await db.select().from(notificacoes).where(eq(notificacoes.utilizadorId, ids.fin.utilizadorId!));
    expect(aviso.some((n) => n.evento === "despesas.submetida")).toBe(true);
    expect((await decidirDespesa(await ctx("fernando@exemplo.pt"), d.id, d.versao, "aprovada")).estado).toBe("aprovada");
  });
});
