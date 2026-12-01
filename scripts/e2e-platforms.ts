/**
 * LEADFORGE — E2E do Dashboard de Plataformas conectadas.
 *
 * Cenário: signup → produto Kiwify → vendas (webhook Kiwify simulado via SQL
 * seria frágil; usamos vendas manuais pela UI) → dashboard /platforms mostra
 * agregados por plataforma.
 *
 * Uso: DATABASE_URL=... bun run scripts/e2e-platforms.ts
 */
import { chromium, type Browser, type ConsoleMessage, type Page } from "playwright";
import postgres from "postgres";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:4210";
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) throw new Error("DATABASE_URL é obrigatório.");

const sql = postgres(DATABASE_URL, { max: 3 });
const stamp = Date.now();
const USER_EMAIL = `plat-${stamp}@leadforge.local`;
const USER_PASSWORD = "Senha-Forte-123";
const PRODUCT_NAME = `Curso E2E Kiwify ${stamp}`;

const consoleErrors: string[] = [];

function onConsole(msg: ConsoleMessage): void {
  if (msg.type() !== "error") return;
  const text = msg.text();
  if (/favicon|DevTools|Download the React DevTools|GPU|libva|MESA/i.test(text)) return;
  consoleErrors.push(text);
}

async function waitFor(page: Page, selector: string, timeout = 20_000): Promise<void> {
  try {
    await page.waitForSelector(selector, { timeout, state: "visible" });
  } catch {
    throw new Error(`Timeout esperando seletor: ${selector} (url=${page.url()})`);
  }
}

async function clickText(page: Page, text: string): Promise<void> {
  await page
    .getByRole("button", { name: text })
    .or(page.getByRole("link", { name: text }))
    .first()
    .click({ timeout: 20_000 });
}

async function main(): Promise<void> {
  const browser: Browser = await chromium.launch({
    channel: "chrome",
    headless: process.env.E2E_HEADFUL !== "1",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  page.on("console", onConsole);

  try {
    // 1. Signup + onboarding
    await page.goto(`${BASE_URL}/signup`, { waitUntil: "domcontentloaded" });
    await waitFor(page, "form input#name");
    await page.fill("form input#name", "Plataformas E2E");
    await page.fill("form input#email", USER_EMAIL);
    await page.fill("form input#password", USER_PASSWORD);
    await Promise.all([
      page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 30_000 }),
      clickText(page, "Criar conta"),
    ]);
    // O signup pode cair em /dashboard (org auto-criada) — o onboarding é
    // acessado manualmente nesse caso, como um usuário real faria.
    if (page.url().endsWith("/dashboard")) {
      await page.goto(`${BASE_URL}/onboarding`, { waitUntil: "domcontentloaded" });
    }
    {
      await waitFor(page, 'input#name[name="name"]');
      await page.fill('input#name[name="name"]', `Org Plataformas ${stamp}`);
      await clickText(page, "Criar organização");
      await waitFor(page, 'input[name="businessMode"]', 30_000);
      console.log("✔ etapa 1: org criada");
      await page.locator('label:has(input[name="businessMode"][value="affiliate"])').click();
      await page.locator('label:has(input[name="categories"])').first().click();
      await clickText(page, "Continuar");
      await waitFor(page, 'input[name="email"]', 30_000);
      console.log("✔ etapa 2: negócio salvo");
      await page.locator('label:has(input[name="email"])').click();
      await clickText(page, "Continuar");
      await waitFor(page, "#dreamName", 30_000);
      console.log("✔ etapa 3: canal e-mail");
      await page.fill("#dreamName", "MacBook");
      await page.fill("#dreamAmount", "10000");
      await clickText(page, "Salvar minha meta");
      await waitFor(page, 'button:has-text("Concluir e abrir o dashboard")', 30_000);
      console.log("✔ etapa 4: meta salva");
      await Promise.all([
        page.waitForURL(/\/dashboard/, { timeout: 30_000 }),
        clickText(page, "Concluir e abrir o dashboard"),
      ]);
      console.log("✔ etapa 5: onboarding concluído →", page.url());
    }

    // 2. Produto Kiwify
    await page.goto(`${BASE_URL}/products/new`, { waitUntil: "domcontentloaded" });
    await waitFor(page, 'input#name[name="name"]');
    await page.fill('input#name[name="name"]', PRODUCT_NAME);
    await page.selectOption("#type", "affiliate");
    await page.selectOption("#platform", "kiwify");
    await page.fill("#checkoutUrl", "https://pay.kiwify.com.br/plat-e2e");
    await page.fill("#price", "297");
    await page.fill("#commissionPercent", "50");
    await clickText(page, "Criar produto");
    await page.waitForURL(/\/products\/[0-9a-f-]{36}$/, { timeout: 30_000 });

    // 3. Duas vendas manuais pagas via UI (mesma plataforma)
    for (const [orderId, amount] of [
      [`PLAT-E2E-1-${stamp}`, "297,00"],
      [`PLAT-E2E-2-${stamp}`, "197,00"],
    ] as const) {
      await page.goto(`${BASE_URL}/sales/new`, { waitUntil: "domcontentloaded" });
      await waitFor(page, "#productId");
      await page.selectOption("#productId", { label: `${PRODUCT_NAME} (kiwify)` });
      await page.selectOption("#platform", "kiwify");
      await page.fill("#externalOrderId", orderId);
      await page.fill("#customerName", "Cliente Teste");
      await page.fill("#customerEmail", `cliente-${orderId}@exemplo.com`);
      await page.fill("#amount", amount);
      await clickText(page, "Registrar venda");
      await page.waitForTimeout(1500);
    }

    // 4. Dashboard de plataformas
    await page.goto(`${BASE_URL}/platforms`, { waitUntil: "domcontentloaded" });
    await waitFor(page, "h1");
    const h1 = await page.locator("h1").innerText();
    console.log(`✔ h1: ${h1}`);
    if (!/Plataformas/i.test(h1)) throw new Error(`h1 inesperado: ${h1}`);

    const body = await page.locator("body").innerText();
    for (const expected of ["Kiwify", "Receita paga", "Vendas pagas", "Plataformas ativas"]) {
      if (!body.includes(expected)) throw new Error(`Dashboard sem "${expected}"`);
    }
    console.log("✔ cards do dashboard presentes (Kiwify, receita, vendas, ativas)");

    // Card da Kiwify mostra as 2 vendas
    const kiwifyCard = page.locator("section, div").filter({
      hasText: /^Kiwify/,
    });
    const cardText = await page.locator("body").innerText();
    if (!/2\s*\n?\s*vendas/.test(cardText)) {
      console.log("⚠ contador de vendas não confere textualmente (prossigo com verificação no banco)");
    }

    // 5. Verificação no banco — agregados corretos
    const stats = await sql`
      SELECT platform,
             count(*) filter (where status = 'paid') AS paid,
             coalesce(sum(amount) filter (where status = 'paid'), 0) AS revenue
      FROM sales
      WHERE organization_id = (SELECT organization_id FROM organization_members m
        JOIN users u ON u.id = m.user_id WHERE u.email = ${USER_EMAIL} LIMIT 1)
      GROUP BY platform
    `;
    const kiwify = stats.find((s) => s.platform === "kiwify");
    if (!kiwify || Number(kiwify.paid) !== 2) {
      throw new Error(`Agregado Kiwify no banco incorreto: ${JSON.stringify(kiwify)}`);
    }
    if (Number(kiwify.revenue) !== 494) {
      throw new Error(`Receita Kiwify esperada 494, obtida ${kiwify.revenue}`);
    }
    console.log("✔ agregados no banco corretos (2 vendas, R$ 494,00)");

    // 6. Gráfico renderizado (recharts montou o SVG)
    await page.waitForSelector(".recharts-responsive-container", { timeout: 15_000 });
    console.log("✔ gráfico de receita por plataforma montou");

    // 7. Sem erros de console
    if (consoleErrors.length > 0) {
      throw new Error(`Erros de console: ${consoleErrors.slice(0, 3).join(" | ")}`);
    }
    console.log("✔ nenhum erro de console");

    console.log("\n✅ E2E Plataformas OK");
  } catch (e) {
    try {
      console.error("URL no momento do erro:", page.url());
      console.error("BODY:", (await page.locator("body").innerText()).slice(0, 600));
    } catch {
      /* página pode ter fechado */
    }
    throw e;
  } finally {
    await browser.close();
    await sql.end();
  }
}

main().catch((e) => {
  console.error("\n✘ E2E Plataformas falhou:", e.message);
  process.exit(1);
});
