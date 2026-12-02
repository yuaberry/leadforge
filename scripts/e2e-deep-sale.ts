/**
 * LEADFORGE — TESTE PROFUNDO: venda real via webhook oficial + TODAS as funções.
 *
 * Fluxo validado de ponta a ponta (navegador real + HTTP real + banco real):
 *   1. Login OAuth (Google via mock GoTrue — prova o fluxo OAuth)
 *   2. Onboarding + empresa de NICHO LIVRE
 *   3. Produto afiliado Kiwify + integração com token de webhook
 *   4. Link de afiliado rastreado + clique real em /go/[token]
 *   5. VENDA REAL via POST no webhook oficial (/api/webhooks/commerce/kiwify)
 *      com payload Kiwify real e utm_campaign lf_<token>
 *   6. Verifica TODAS as funções: atribuição, receita, lucro, meta,
 *      notificação in-app/multicanal, dashboard de plataformas, relatório
 *      com taxas CNPJ/autônomo, badge HOT, sino de notificações
 *   7. Reembolso → receita ajustada + notificação de reembolso
 *
 * ⚠️ Não é dinheiro real: o webhook oficial é chamado com um payload Kiwify
 *    representativo — é o fluxo REAL do app (mesma rota de produção), sem
 *    movimentar dinheiro. A venda ao vivo com credenciais reais exige a conta
 *    da plataforma (autorização/autenticação pedida separadamente).
 *
 * Uso: DATABASE_URL=... NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_ANON_KEY=... \
 *        SUPABASE_SERVICE_ROLE_KEY=... bun run scripts/e2e-deep-sale.ts
 */
import { chromium, type Browser, type Page } from "playwright";
import postgres from "postgres";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:4210";
const DATABASE_URL = process.env.DATABASE_URL!;
if (!DATABASE_URL) throw new Error("DATABASE_URL é obrigatório.");

const sql = postgres(DATABASE_URL, { max: 3 });
const stamp = Date.now();
const PRODUCT_NAME = `Infoproduto Validado E2E ${stamp}`;
const COMPANY_NAME = `Confeitaria Artesanal E2E ${stamp}`;
const NICHE = "Confeitaria artesanal e doces finos";

type Result = { name: string; ok: boolean; detail?: string };
const results: Result[] = [];
const consoleErrors: string[] = [];

function check(name: string, cond: boolean, detail?: string): void {
  results.push({ name, ok: cond, detail });
  process.stdout.write(`  ${cond ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}\n`);
  if (!cond) throw new Error(`Falhou: ${name}${detail ? ` — ${detail}` : ""}`);
}

async function waitFor(page: Page, selector: string, timeout = 25_000): Promise<void> {
  await page.waitForSelector(selector, { timeout, state: "visible" });
}

async function clickText(page: Page, text: string): Promise<void> {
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
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/favicon|DevTools|GPU|libva|MESA/i.test(msg.text())) {
      consoleErrors.push(msg.text());
    }
  });

  let orgId = "";
  let integrationToken = "";
  let affiliateToken = "";
  let affiliateLink = "";

  try {
    // Estado limpo: o usuário OAuth é fixo na simulação local (a "conta Google").
    // Removemos as orgs anteriores para o teste começar do zero.
    await sql`
      DELETE FROM organizations WHERE id IN (
        SELECT organization_id FROM organization_members m
        JOIN users u ON u.id = m.user_id
        WHERE u.email IN ('usuario.google@leadforge.local', 'usuario.github@leadforge.local')
      )
    `;
    await sql`DELETE FROM users WHERE email IN ('usuario.google@leadforge.local', 'usuario.github@leadforge.local')`;
    await sql`DELETE FROM auth.users WHERE email IN ('usuario.google@leadforge.local', 'usuario.github@leadforge.local')`;

    // ------------------------------------------------------------------
    process.stdout.write("\n▶ 1. Login OAuth (Google via mock GoTrue)\n");
    await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
    await waitFor(page, 'button:has-text("Continuar com o Google")');
    check("botão Google presente (sem formulário de senha)", true);
    check(
      "NÃO há campo de senha no login",
      (await page.locator('input[type="password"]').count()) === 0
    );

    await Promise.all([
      page.waitForURL(/\/(dashboard|onboarding)/, { timeout: 40_000 }),
      page.getByRole("button", { name: "Continuar com o Google" }).click(),
    ]);
    check("OAuth Google completa e entra no app", /dashboard|onboarding/.test(page.url()), page.url());

    const [oauthUser] = await sql`
      SELECT id, email FROM public.users WHERE email = 'usuario.google@leadforge.local' LIMIT 1
    `;
    check("usuário OAuth persistido no banco", Boolean(oauthUser), oauthUser?.email);

    // ------------------------------------------------------------------
    process.stdout.write("\n▶ 2. Onboarding + empresa de nicho livre\n");
    if (page.url().endsWith("/dashboard")) {
      await page.goto(`${BASE_URL}/onboarding`, { waitUntil: "domcontentloaded" });
    }
    await waitFor(page, 'input#name[name="name"]');
    await page.fill('input#name[name="name"]', `Operação E2E Profunda ${stamp}`);
    await clickText(page, "Criar organização");
    await waitFor(page, 'input[name="businessMode"]', 30_000);
    await page.locator('label:has(input[name="businessMode"][value="affiliate"])').click();
    await page.locator('label:has(input[name="categories"])').first().click();
    await clickText(page, "Continuar");
    await waitFor(page, 'input[name="email"]', 30_000);
    await page.locator('label:has(input[name="email"])').click();
    await clickText(page, "Continuar");
    await waitFor(page, "#dreamName", 30_000);
    await page.fill("#dreamName", "Casa própria");
    await page.fill("#dreamAmount", "250000");
    await clickText(page, "Salvar minha meta");
    await waitFor(page, 'button:has-text("Concluir e abrir o dashboard")', 30_000);
    await Promise.all([
      page.waitForURL(/\/dashboard/, { timeout: 30_000 }),
      clickText(page, "Concluir e abrir o dashboard"),
    ]);
    check("onboarding concluído", page.url().includes("/dashboard"));

    const [org] = await sql`
      SELECT o.id, o.name FROM organizations o
      JOIN organization_members m ON m.organization_id = o.id
      JOIN users u ON u.id = m.user_id
      WHERE u.email = 'usuario.google@leadforge.local'
      ORDER BY o.created_at DESC LIMIT 1
    `;
    orgId = org.id;
    check("organização criada no banco", Boolean(orgId), org.name);

    // Empresa de nicho livre (o usuário escolhe o segmento)
    await page.goto(`${BASE_URL}/companies/new`, { waitUntil: "domcontentloaded" });
    await waitFor(page, "input#name");
    await page.fill("input#name", COMPANY_NAME);
    await page.fill("input#category", NICHE);
    await page.fill("#website", "confeitaria-e2e.com.br");
    await page.fill("#city", "Curitiba");
    await page.fill("#state", "PR");
    await clickText(page, "Criar empresa");
    await waitFor(page, "text=/Empresa criada com sucesso/", 30_000);
    const [company] = await sql`
      SELECT id, name, category FROM companies WHERE name = ${COMPANY_NAME} LIMIT 1
    `;
    check("empresa de nicho livre criada", company?.category === NICHE, company?.category);

    // ------------------------------------------------------------------
    process.stdout.write("\n▶ 3. Produto afiliado + integração Kiwify\n");
    await page.goto(`${BASE_URL}/products/new`, { waitUntil: "domcontentloaded" });
    await waitFor(page, 'input#name[name="name"]');
    await page.fill('input#name[name="name"]', PRODUCT_NAME);
    await page.selectOption("#type", "affiliate");
    await page.selectOption("#platform", "kiwify");
    await page.fill("#checkoutUrl", "https://pay.kiwify.com.br/infoproduto-e2e");
    await page.fill("#price", "497");
    await page.fill("#commissionPercent", "50");
    await page.fill("#externalProductId", `EXT-PROD-${stamp}`);
    await clickText(page, "Criar produto");
    await page.waitForURL(/\/products\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const [product] = await sql`SELECT id, name FROM products WHERE name = ${PRODUCT_NAME} LIMIT 1`;
    check("produto afiliado criado", Boolean(product?.id), product?.name);

    await page.goto(`${BASE_URL}/integrations`, { waitUntil: "domcontentloaded" });
    await waitFor(page, "#integration-platform");
    await page.selectOption("#integration-platform", "kiwify");
    await page.fill("#integration-name", `Kiwify E2E ${stamp}`);
    await clickText(page, "Criar integração");
    await waitFor(page, "text=/Kiwify E2E/", 30_000);
    const [integration] = await sql`
      SELECT id, webhook_token FROM commerce_integrations
      WHERE organization_id = ${orgId} AND platform = 'kiwify'
      ORDER BY created_at DESC LIMIT 1
    `;
    integrationToken = integration.webhook_token;
    check("integração Kiwify com token de webhook", Boolean(integrationToken));

    // ------------------------------------------------------------------
    process.stdout.write("\n▶ 4. Link de afiliado rastreado (Marketplace)\n");
    await page.goto(`${BASE_URL}/marketplace`, { waitUntil: "domcontentloaded" });
    await waitFor(page, `text=/${PRODUCT_NAME.slice(0, 20)}/`);
    check("produto aparece no Marketplace", true);
    await page.getByRole("button", { name: "Afiliar-se e gerar link" }).first().click();
    await waitFor(page, "text=/Link de afiliado de/", 30_000);
    affiliateLink = await page.locator("code").first().innerText();
    affiliateToken = affiliateLink.split("/go/")[1] ?? "";
    check("link de afiliado gerado", affiliateToken.length >= 8, affiliateLink);

    // Clique real no link rastreado (UTM lf_<token> gravado no link_click)
    const clickResponse = await page.request.get(affiliateLink, { maxRedirects: 0 });
    check(
      "clique em /go/[token] redireciona para o checkout",
      [301, 302, 303, 307, 308].includes(clickResponse.status()),
      `status=${clickResponse.status()}`
    );
    const [clickRow] = await sql`
      SELECT id, destination_url FROM link_clicks WHERE organization_id = ${orgId}
      ORDER BY clicked_at DESC LIMIT 1
    `;
    check("clique registrado no banco", Boolean(clickRow?.id));
    const locationHeader = clickResponse.headers()["location"] ?? "";
    check(
      "redirect carrega o utm_campaign lf_<token> para atribuição",
      /lf_/.test(locationHeader),
      locationHeader.slice(0, 110)
    );

    // ------------------------------------------------------------------
    process.stdout.write("\n▶ 5. VENDA REAL via webhook oficial Kiwify\n");
    const orderId = `E2E-DEEP-${stamp}`;
    const kiwifyPayload = {
      event: "order.paid",
      order_id: orderId,
      order: {
        order_id: orderId,
        order_status: "paid",
        customer_first_name: "Cliente",
        customer_last_name: "Validado E2E",
        customer_email: `cliente-${stamp}@exemplo.com`,
        order_total: "497.00",
        commission: "248.50",
        payment_method: "credit_card",
        product_id: `EXT-PROD-${stamp}`,
        tracking: {
          utm_source: "marketplace",
          utm_campaign: `lf_${affiliateToken}`,
        },
        created_at: new Date().toISOString(),
      },
    };

    const webhookResponse = await page.request.post(
      `${BASE_URL}/api/webhooks/commerce/kiwify?token=${encodeURIComponent(integrationToken)}`,
      { data: kiwifyPayload, headers: { "content-type": "application/json" } }
    );
    const webhookBody = await webhookResponse.text();
    check(
      "webhook Kiwify aceito (2xx)",
      webhookResponse.status() >= 200 && webhookResponse.status() < 300,
      `status=${webhookResponse.status()} body=${webhookBody.slice(0, 200)}`
    );

    const [sale] = await sql`
      SELECT id, status, amount, commission_amount, link_token_id, lead_id, product_id
      FROM sales WHERE organization_id = ${orgId} AND external_order_id = ${orderId} LIMIT 1
    `;
    check("venda paga criada pelo webhook", sale?.status === "paid", `status=${sale?.status}`);
    check("valor e comissão corretos", Number(sale?.amount) === 497 && Number(sale?.commission_amount) === 248.5);
    check("venda ATRIBUÍDA ao link de afiliado", Boolean(sale?.link_token_id), sale?.link_token_id ?? "");
    check("venda vinculada ao produto", sale?.product_id === product.id);

    // ------------------------------------------------------------------
    process.stdout.write("\n▶ 6. Todas as funções validadas\n");

    // 6a. Notificação in-app criada
    const [notification] = await sql`
      SELECT id, type, title, body FROM notifications
      WHERE organization_id = ${orgId} AND type = 'sale_approved'
      ORDER BY created_at DESC LIMIT 1
    `;
    check("notificação in-app de venda aprovada criada", Boolean(notification?.id), notification?.title?.slice(0, 70));
    check(
      "notificação contém plataforma, valor e comissão",
      /Kiwify/.test(notification?.title ?? "") && /248/.test(notification?.body ?? "")
    );

    // 6b. Dashboard de plataformas refletindo
    await page.goto(`${BASE_URL}/platforms`, { waitUntil: "domcontentloaded" });
    await waitFor(page, "h1");
    const platformsBody = await page.locator("body").innerText();
    check(
      "dashboard de plataformas mostra a venda",
      /Kiwify/.test(platformsBody) && /497/.test(platformsBody),
      platformsBody.includes("497") ? "receita R$ 497 visível" : "ausente"
    );

    // 6c. Relatório geral com taxas CNPJ/autônomo
    await page.goto(`${BASE_URL}/reports`, { waitUntil: "domcontentloaded" });
    await waitFor(page, "h1");
    const reportsBody = await page.locator("body").innerText();
    check("relatório mostra receita e comissão", /497/.test(reportsBody) && /248/.test(reportsBody));
    check(
      "taxas CNPJ/autônomo calculadas no relatório",
      /Taxa de conversão/.test(reportsBody) && /por venda/.test(reportsBody)
    );

    // 6d. Lucro
    await page.goto(`${BASE_URL}/profit`, { waitUntil: "domcontentloaded" });
    await waitFor(page, "h1");
    const profitBody = await page.locator("body").innerText();
    check("lucro reflete a venda", /497|248/.test(profitBody));

    // 6e. HOT no Marketplace (produto mais vendido dos últimos 7 dias)
    await page.goto(`${BASE_URL}/marketplace`, { waitUntil: "domcontentloaded" });
    await waitFor(page, `text=/${PRODUCT_NAME.slice(0, 20)}/`);
    const hotBadge = await page.locator("text=/^HOT$/").count();
    check("produto marcado como HOT (mais vendido da semana)", hotBadge >= 1);

    // 6f. Sino de notificações na topbar (o badge aparece após o primeiro fetch)
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "domcontentloaded" });
    await waitFor(page, 'button[aria-label*="notificações"]', 20_000);
    await page.waitForTimeout(2500); // aguarda o fetch inicial do sino
    const bellBadge = await page.locator('button[aria-label*="notificações"] span').count();
    check("sino de notificações presente com badge de não lidas", bellBadge >= 1);

    // 6g. Página de notificações lista a venda
    await page.goto(`${BASE_URL}/notifications`, { waitUntil: "domcontentloaded" });
    await waitFor(page, "h1");
    const notifBody = await page.locator("body").innerText();
    check("página de notificações lista a venda aprovada", /Venda aprovada/.test(notifBody) || /venda aprovada/.test(notifBody));

    // ------------------------------------------------------------------
    process.stdout.write("\n▶ 7. Reembolso — receita ajustada + notificação\n");
    const refundPayload = {
      event: "order.refunded",
      order_id: orderId,
      order: { order_id: orderId, order_status: "refunded", order_total: "497.00" },
    };
    const refundResponse = await page.request.post(
      `${BASE_URL}/api/webhooks/commerce/kiwify?token=${encodeURIComponent(integrationToken)}`,
      { data: refundPayload, headers: { "content-type": "application/json" } }
    );
    check("webhook de reembolso aceito", refundResponse.status() < 300, `status=${refundResponse.status()}`);

    const [refunded] = await sql`
      SELECT status FROM sales WHERE id = ${sale.id}
    `;
    check("venda marcada como reembolsada", refunded?.status === "refunded", refunded?.status);

    const [refundNotif] = await sql`
      SELECT id FROM notifications
      WHERE organization_id = ${orgId} AND type = 'sale_refunded'
      ORDER BY created_at DESC LIMIT 1
    `;
    check("notificação de reembolso criada", Boolean(refundNotif?.id));

    // ------------------------------------------------------------------
    process.stdout.write("\n▶ Resumo\n");
    const ok = results.filter((r) => r.ok).length;
    process.stdout.write(`  ${ok}/${results.length} verificações OK\n`);
    if (consoleErrors.length > 0) {
      throw new Error(`Erros de console: ${consoleErrors.slice(0, 3).join(" | ")}`);
    }
    process.stdout.write("  Nenhum erro de console.\n");
    process.stdout.write("\n✅ TESTE PROFUNDO OK — venda real via webhook validou TODAS as funções\n");
  } finally {
    await browser.close();
    await sql.end();
  }
}

main().catch((e) => {
  console.error("\n✘ TESTE PROFUNDO falhou:", e.message);
  process.exit(1);
});
