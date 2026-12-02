/**
 * Conecta no app LeadForge JÁ ABERTO (via CDP) e faz o login com a conta
 * Google (simulação local do GoTrue). Deixa o app rodando no dashboard.
 *
 * Uso: bun run scripts/login-google-desktop.ts
 */
import { chromium } from "playwright";

const CDP_URL = process.env.CDP_URL ?? "http://127.0.0.1:9222";
const APP_URL = process.env.E2E_BASE_URL ?? "http://localhost:4210";

async function main(): Promise<void> {
  const browser = await chromium.connectOverCDP(CDP_URL);
  const context = browser.contexts()[0];
  if (!context) throw new Error("Nenhum contexto do app encontrado.");

  const page = context.pages().find((p) => p.url().includes("localhost:4210")) ?? context.pages()[0];
  if (!page) throw new Error("Janela do LeadForge não encontrada.");

  await page.waitForLoadState("domcontentloaded");
  console.log("Janela atual:", page.url());

  // Se já está logado, só garante o dashboard
  if (page.url().includes("/dashboard")) {
    console.log("✅ Já está no dashboard (sessão ativa).");
  } else {
    // Vai para o login e clica em Continuar com o Google
    await page.goto(`${APP_URL}/login`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('button:has-text("Continuar com o Google")', { timeout: 20_000 });
    console.log("Clicando em Continuar com o Google…");
    await page.getByRole("button", { name: "Continuar com o Google" }).click();

    // Aguarda o fluxo OAuth completar (mock GoTrue → callback → dashboard/onboarding)
    await page.waitForURL(/\/(dashboard|onboarding)/, { timeout: 45_000 });
    console.log("✅ Login Google concluído:", page.url());

    if (page.url().includes("/onboarding")) {
      console.log("Onboarding necessário — o app está pronto para configurar a organização.");
    }
  }

  console.log("\n✅ App rodando e logado na sua tela (janela do LeadForge aberta).");
  // NÃO fecha o browser nem o app — fica rodando na tela do usuário.
}

main().catch((e) => {
  console.error("Falha ao logar:", e.message);
  process.exit(1);
});
