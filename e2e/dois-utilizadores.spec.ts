import { expect, test, type Browser, type Page } from "@playwright/test";

async function entrarComo(browser: Browser, email: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto("/login");
  await page.getByRole("button", { name: new RegExp(email) }).click();
  await page.waitForURL("/");
  return page;
}

async function abrirFicha(page: Page, nome: string) {
  await page.goto("/pessoas");
  await page.getByRole("link", { name: nome }).click();
  await expect(page.getByRole("heading", { name: nome })).toBeVisible();
  await expect(page.getByText("Em direto")).toBeVisible();
}

test("dois utilizadores na mesma ficha: presença, atualização em direto e conflito", async ({ browser }) => {
  const rita = await entrarComo(browser, "rita@exemplo.pt");
  const marta = await entrarComo(browser, "admin@exemplo.pt");
  await abrirFicha(rita, "Ana Costa");
  await abrirFicha(marta, "Ana Costa");

  // 1. Cada uma vê que a outra está na mesma ficha.
  await expect(rita.getByText("Também a ver: Marta Admin")).toBeVisible();
  await expect(marta.getByText("Também a ver: Rita Sousa")).toBeVisible();
  await rita.screenshot({ path: "e2e/capturas/1-presenca.png", fullPage: true });

  // 2. A Marta grava; a Rita (sem edições por gravar) vê o valor novo sem recarregar.
  await marta.getByLabel("Cargo").fill("Técnica sénior");
  await marta.getByRole("button", { name: "Gravar alterações" }).click();
  await expect(marta.getByText("Alterações gravadas.")).toBeVisible();
  await expect(rita.getByText("Marta Admin alterou uma ficha de pessoa")).toBeVisible();
  await expect(rita.getByLabel("Cargo")).toHaveValue("Técnica sénior");
  await rita.screenshot({ path: "e2e/capturas/2-atualizacao-em-direto.png", fullPage: true });

  // 3. As duas editam ao mesmo tempo: a Rita está a meio quando a Marta grava.
  await rita.getByLabel("Telefone").fill("912 345 678");
  await rita.getByLabel("Cargo").fill("Coordenadora técnica");
  await marta.getByLabel("Cargo").fill("Responsável de equipa");
  await marta.getByRole("button", { name: "Gravar alterações" }).click();
  await expect(marta.getByText("Alterações gravadas.")).toBeVisible();
  await expect(rita.getByText(/gravou alterações nesta ficha enquanto editava/)).toBeVisible();
  await expect(rita.getByLabel("Cargo")).toHaveValue("Coordenadora técnica"); // o que a Rita escreveu não se perde

  await rita.getByRole("button", { name: "Gravar alterações" }).click();
  await expect(rita.getByText(/Marta Admin alterou esta ficha às/)).toBeVisible();
  await expect(rita.getByRole("cell", { name: "Responsável de equipa" })).toBeVisible();
  await rita.screenshot({ path: "e2e/capturas/3-conflito.png", fullPage: true });

  // 4. A Rita decide manter os seus valores; fica gravado e a Marta vê-os em direto.
  await rita.getByRole("button", { name: "Gravar os meus valores por cima" }).click();
  await expect(rita.getByText("Alterações gravadas.")).toBeVisible();
  await expect(marta.getByLabel("Cargo")).toHaveValue("Coordenadora técnica");
  await expect(marta.getByText("Rita Sousa").first()).toBeVisible();
  await marta.screenshot({ path: "e2e/capturas/4-historico.png", fullPage: true });
});

test("pedido de férias chega ao gestor em direto e só uma decisão conta", async ({ browser }) => {
  const ana = await entrarComo(browser, "ana@exemplo.pt");
  const goncalo = await entrarComo(browser, "goncalo@exemplo.pt");
  const rita = await entrarComo(browser, "rita@exemplo.pt");
  await goncalo.goto("/ferias/aprovacoes");
  await rita.goto("/ferias/aprovacoes");
  await expect(goncalo.getByText("Em direto")).toBeVisible();
  await expect(rita.getByText("Em direto")).toBeVisible();

  await ana.goto("/ferias");
  await ana.getByLabel("De").fill("2027-07-12");
  await ana.getByLabel("Até").fill("2027-07-16");
  await expect(ana.getByText("5 dias úteis")).toBeVisible();
  await ana.getByRole("button", { name: /Pedir/ }).click();
  await expect(ana.getByText(/Pedido enviado/)).toBeVisible();

  // Aparece nos dois aprovadores sem recarregar, e o sino do gestor mostra 1.
  await expect(goncalo.getByText("Ana Costa")).toBeVisible();
  await expect(rita.getByText("Ana Costa")).toBeVisible();
  await expect(goncalo.getByRole("button", { name: /Notificações \(1 por ler\)/ })).toBeVisible();
  await goncalo.screenshot({ path: "e2e/capturas/5-aprovacoes.png", fullPage: true });

  // Os dois carregam ao mesmo tempo: um ganha, o outro recebe o aviso e a linha desaparece.
  await Promise.all([
    goncalo.getByRole("button", { name: "Aprovar" }).click(),
    rita.getByRole("button", { name: "Rejeitar" }).click(),
  ]);
  await expect(goncalo.getByText("Sem registos.")).toBeVisible();
  await expect(rita.getByText("Sem registos.")).toBeVisible();

  await ana.goto("/ferias");
  await expect(ana.getByText(/aprovado|rejeitado/).first()).toBeVisible();
  await ana.screenshot({ path: "e2e/capturas/6-ferias-colaborador.png", fullPage: true });
});
