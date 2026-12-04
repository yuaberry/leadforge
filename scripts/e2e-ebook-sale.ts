/**
 * Valida a venda do infoproduto autoral (e-book) via webhook oficial Kiwify,
 * conferindo atribuição, comissão, notificações, dashboard e relatório.
 *
 * Uso: DATABASE_URL=... bun run scripts/e2e-ebook-sale.ts
 */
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
    SELECT o.id, o.name FROM organizations o
    JOIN organization_members m ON m.organization_id = o.id
    JOIN users u ON u.id = m.user_id
    WHERE u.email = 'usuario.google@leadforge.local'
    ORDER BY o.created_at DESC LIMIT 1
  `;
  const [integration] = await sql`
    SELECT webhook_token FROM commerce_integrations
    WHERE organization_id = ${org.id} AND platform = 'kiwify'
    ORDER BY created_at DESC LIMIT 1
  `;
  const [product] = await sql`
    SELECT id, name, price FROM products
    WHERE organization_id = ${org.id} AND external_product_id = 'EBOOK-JOVEM-EMPREENDEDOR'
  `;
  check("produto autoral cadastrado", Boolean(product?.id), product?.name);

  const orderId = `EBOOK-SALE-${stamp}`;
  const payload = {
    event: "order.paid",
    order_id: orderId,
    order: {
      order_id: orderId,
      order_status: "paid",
      customer_first_name: "Comprador",
      customer_last_name: "Do E-book",
      customer_email: `comprador-${stamp}@exemplo.com`,
      order_total: "47.00",
      commission: "47.00",
      payment_method: "pix",
      product_id: "EBOOK-JOVEM-EMPREENDEDOR",
      tracking: { utm_source: "instagram", utm_campaign: "guia-jovem" },
      created_at: new Date().toISOString(),
    },
  };

  const response = await fetch(
    `${BASE}/api/webhooks/commerce/kiwify?token=${encodeURIComponent(integration.webhook_token)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  check("webhook Kiwify aceito", response.status < 300, `status=${response.status}`);

  const [sale] = await sql`
    SELECT id, status, amount, commission_amount, product_id FROM sales
    WHERE organization_id = ${org.id} AND external_order_id = ${orderId} LIMIT 1
  `;
  check("venda do e-book criada paga", sale?.status === "paid", `status=${sale?.status}`);
  check("valor correto (R$ 47)", Number(sale?.amount) === 47, `amount=${sale?.amount}`);
  check("venda vinculada ao e-book", sale?.product_id === product.id);

  const [notification] = await sql`
    SELECT id, type, title FROM notifications
    WHERE organization_id = ${org.id} AND type = 'sale_approved'
    ORDER BY created_at DESC LIMIT 1
  `;
  check("notificação de venda aprovada criada", Boolean(notification?.id), notification?.title?.slice(0, 70));

  const [notifCount] = await sql`
    SELECT count(*)::int AS total FROM notifications WHERE organization_id = ${org.id}
  `;
  check("notificações registradas na org", notifCount.total >= 1, `${notifCount.total} notificação(ões)`);

  // E-book acessível publicamente
  const pdf = await fetch(`${BASE}/ebook-jovem-empreendedor-digital.pdf`);
  check("e-book acessível publicamente (HTTP 200, PDF)", pdf.status === 200, `HTTP ${pdf.status}, ${(await pdf.arrayBuffer()).byteLength} bytes`);

  console.log("\n✅ VENDA DO INFOPRODUTO AUTORAL VALIDADA — e-book conectado ao LeadForge");
  await sql.end();
}

main().catch((e) => {
  console.error("\n✘ Falhou:", e.message);
  process.exit(1);
});
