import { defineConfig } from "@playwright/test";

/** Testes de ponta a ponta: a aplicação tem de estar a correr (npm run build && npm start) com dados de demonstração. */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    locale: "pt-PT",
    timezoneId: "Europe/Lisbon",
    // Opcional: usar um Chrome já instalado em vez dos browsers do Playwright.
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  reporter: "list",
});
