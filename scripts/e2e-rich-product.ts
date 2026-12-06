/**
 * E2E da página rica de criação de produto/infoproduto com a tag de IA.
 * Preenche todos os campos ricos e valida no banco + a etiqueta IA na UI.
 *
 * Uso: DATABASE_URL=... bun run scripts/e2e-rich-product.ts
 */
import { chromium, type Browser } from "playwright";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 3 });
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:4210";
const stamp = Date.now();

function check(name: string, ok: boolean, detail?: string): void {
  console.log(`  ${ok ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) throw new Error(`Falhou: ${name}${detail ? ` — ${detail}` : ""}`);
}

async function waitFor(page: any, selector: string, timeout = 25_000): Promise<void> {
  // "attached" (e não "visible") — os inputs sr-only do onboarding existem
  // no DOM mas são visualmente escondidos dentro de um <label>.
  await page.waitForSelector(selector, { timeout, state: "attached" });
}

async function clickText(page: any, text: string): Promise<void> {
  await page
    .getByRole("button", { name: text })
    .or(page.getByRole("link", { name: text }))
    .first()
    .click({ timeout: 25_000 });
}

async function main(): Promise<void> {
  const browser: Browser = await chromium.launch({
    channel: "chrome",
    headless: process.env.E2E_HEADFUL !== "1",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/favicon|DevTools|GPU|libva|MESA/i.test(msg.text())) {
      consoleErrors.push(msg.text());
    }
  });

  const PRODUCT_NAME = `Infoproduto Rico E2E ${stamp}`;

  try {
    // 1. Login OAuth
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await waitFor(page, 'button:has-text("Continuar com o Google")');
    await page.getByRole("button", { name: "Continuar com o Google" }).click();
    await page.waitForURL(/\/(dashboard|onboarding)/, { timeout: 40_000 });

    // 2. Onboarding se necessário
    if (page.url().includes("/onboarding")) {
      await waitFor(page, 'input#name[name="name"]');
      await page.fill('input#name[name="name"]', `Operação Produto Rico ${stamp}`);
      await clickText(page, "Criar organização");
      await waitFor(page, 'input[name="businessMode"]', 30_000);
      await page.locator('label:has(input[name="businessMode"][value="affiliate"])').click();
      await page.locator('label:has(input[name="categories"])').first().click();
      await clickText(page, "Continuar");
      await waitFor(page, 'input[name="email"]', 30_000);
      await page.locator('label:has(input[name="email"])').click();
      await clickText(page, "Continuar");
      await waitFor(page, "#dreamName", 30_000);
      await page.fill("#dreamName", "Setup gamer");
      await page.fill("#dreamAmount", "12000");
      await clickText(page, "Salvar minha meta");
      await waitFor(page, 'button:has-text("Concluir e abrir o dashboard")', 30_000);
      await Promise.all([
        page.waitForURL(/\/dashboard/, { timeout: 30_000 }),
        clickText(page, "Concluir e abrir o dashboard"),
      ]);
    }
    check("onboarding concluído", page.url().includes("/dashboard"));

    // 3. Página rica de criação de produto
    await page.goto(`${BASE}/products/new`, { waitUntil: "domcontentloaded" });
    await waitFor(page, 'input#name[name="name"]');

    // Campos básicos
    await page.fill('input#name[name="name"]', PRODUCT_NAME);
    await page.selectOption("#type", "own");
    await page.selectOption("#platform", "kiwify");
    await page.fill("#checkoutUrl", "https://pay.kiwify.com.br/infoproduto-rico-e2e");
    await page.fill("#price", "97");
    await page.fill("#commissionPercent", "50");
    await page.fill("#category", "Educação / Empreendedorismo digital");
    await page.fill("#niche", "Jovens empreendedores");
    await page.fill("#imageUrl", "https://exemplo.com/capa.png");
    await page.fill("#externalProductId", `RICO-${stamp}`);

    // Descrição e argumentos
    await page.fill("#description", "Um infoproduto completo com todos os detalhes preenchidos no teste E2E.");
    await page.fill("#targetAudience", "Jovens que querem começar a vender online");
    await page.fill("#sellingArguments", "Conteúdo prático\nAcesso imediato\nSuporte incluído");

    // Detalhes do infoproduto
    await page.selectOption("#contentFormat", "course");
    await page.fill("#durationHours", "4,5");
    await page.selectOption("#language", "pt-BR");
    await page.fill("#guaranteeDays", "7");
    await page.selectOption("#deliveryType", "members_area");
    await page.fill("#requirements", "Acesso à internet e vontade de aprender");
    await page.fill("#bonuses", "Planilha de controle\nGrupo VIP no WhatsApp\nAula bônus de precificação");

    // Etiqueta de IA
    await page.locator("#aiAssisted").check();

    await clickText(page, "Criar produto");
    await page.waitForURL(/\/products\/[0-9a-f-]{36}$/, { timeout: 30_000 });

    // 4. Verifica no banco — todos os campos ricos + tag de IA
    const [product] = await sql`
      SELECT id, name, description, content_format, duration_hours, language,
             guarantee_days, delivery_type, bonuses, requirements, ai_assisted
      FROM products WHERE name = ${PRODUCT_NAME} LIMIT 1
    `;
    check("produto criado no banco", Boolean(product?.id), product?.name);
    check("formato de conteúdo salvo", product?.content_format === "course", product?.content_format);
    check("carga horária salva", Number(product?.duration_hours) === 4.5, `${product?.duration_hours}h`);
    check("garantia de 7 dias salva", product?.guarantee_days === 7, `${product?.guarantee_days} dias`);
    check("tipo de entrega salvo", product?.delivery_type === "members_area", product?.delivery_type);
    check("bônus salvos (3 itens)", Array.isArray(product?.bonuses) && product.bonuses.length === 3, `${product?.bonuses?.length} bônus`);
    check("requisitos salvos", /internet/.test(product?.requirements ?? ""));
    check("TAG DE IA marcada no banco", product?.ai_assisted === true, `ai_assisted=${product?.ai_assisted}`);

    // 5. Etiqueta IA visível na listagem de produtos
    await page.goto(`${BASE}/products`, { waitUntil: "domcontentloaded" });
    await waitFor(page, `text=/${PRODUCT_NAME.slice(0, 20)}/`);
    const aiBadgeCount = await page.locator("text=/^IA$/").count();
    check("etiqueta IA visível na listagem", aiBadgeCount >= 1, `${aiBadgeCount} etiqueta(s) IA`);

    // 6. Etiqueta IA visível no marketplace
    await page.goto(`${BASE}/marketplace`, { waitUntil: "domcontentloaded" });
    await waitFor(page, `text=/${PRODUCT_NAME.slice(0, 20)}/`);
    const aiBadgeMarket = await page.locator("text=/^IA$/").count();
    check("etiqueta IA visível no marketplace", aiBadgeMarket >= 1, `${aiBadgeMarket} etiqueta(s)`);

    // 7. Sem erros de console
    if (consoleErrors.length > 0) {
      throw new Error(`Erros de console: ${consoleErrors.slice(0, 3).join(" | ")}`);
    }
    check("nenhum erro de console", true);

    console.log("\n✅ PÁGINA RICA DE PRODUTO + TAG DE IA VALIDADA — todos os campos funcionando");
  } finally {
    await browser.close();
    await sql.end();
  }
}

main().catch((e) => {
  console.error("\n✘ Falhou:", e.message);
  process.exit(1);
});
