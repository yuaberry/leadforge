/**
 * E2E da confirmação real de pagamento Pix: acessa a página pública /pay/[token],
 * preenche o formulário "Já paguei" e verifica a venda paga no banco.
 *
 * Uso: DATABASE_URL=... bun run scripts/e2e-pix-confirm.ts
 */
import { chromium } from "playwright";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 3 });
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:4210";
const stamp = Date.now();

function check(name: string, ok: boolean, detail?: string): void {
  console.log(`  ${ok ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) throw new Error(`Falhou: ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main(): Promise<void> {
  const [org] = await sql`
    SELECT o.id FROM organizations o
    JOIN organization_members m ON m.organization_id = o.id
    JOIN users u ON u.id = m.user_id
    WHERE u.email = 'usuario.google@leadforge.local'
    ORDER BY o.created_at DESC LIMIT 1
  `;
  const [linkToken] = await sql`
    SELECT token FROM link_tokens WHERE organization_id = ${org.id} AND active = true
    ORDER BY created_at DESC LIMIT 1
  `;

  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();

  try {
    await page.goto(`${BASE}/pay/${linkToken.token}`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("img[alt*='QR Code']", { timeout: 20_000 });
    check("página de pagamento com QR renderizada", true);

    await page.fill("#customerName", "Comprador Confirmacao E2E");
    await page.fill("#customerEmail", `comprador-${stamp}@exemplo.com`);
    await page.getByRole("button", { name: "Já paguei com Pix" }).click();

    await page.waitForSelector("text=/Pagamento confirmado/", { timeout: 25_000 });
    check("confirmação exibida ao comprador", true);

    const [sale] = await sql`
      SELECT id, status, amount, customer_name FROM sales
      WHERE organization_id = ${org.id} AND customer_name = 'Comprador Confirmacao E2E'
      ORDER BY occurred_at DESC LIMIT 1
    `;
    check("venda registrada paga pela confirmação", sale?.status === "paid", `R$ ${sale?.amount}`);

    const [notification] = await sql`
      SELECT id, title FROM notifications
      WHERE organization_id = ${org.id} AND type = 'sale_approved'
      ORDER BY created_at DESC LIMIT 1
    `;
    check("vendedor notificado da venda", Boolean(notification?.id), notification?.title?.slice(0, 60));

    console.log("\n✅ CONFIRMAÇÃO DE PAGAMENTO PIX VALIDADA — venda entra automaticamente no app");
  } finally {
    await browser.close();
    await sql.end();
  }
}

main().catch((e) => {
  console.error("\n✘ Falhou:", e.message);
  process.exit(1);
});
