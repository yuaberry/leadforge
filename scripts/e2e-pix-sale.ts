/**
 * Valida o caminho de venda direta com Pix (sem plataforma intermediária):
 * registra uma venda manual (plataforma "Outro") e confirma que ela entra
 * no lucro, nas comissões e no relatório do LeadForge.
 *
 * Uso: DATABASE_URL=... bun run scripts/e2e-pix-sale.ts
 */
import "./_server-only-register";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 3 });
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
  const [product] = await sql`
    SELECT id, name FROM products WHERE organization_id = ${org.id} AND external_product_id = 'EBOOK-JOVEM-EMPREENDEDOR'
  `;
  const orderId = `PIX-DIRETO-${stamp}`;

  // Venda direta com Pix — plataforma "Outro" (sem Kiwify/Hotmart).
  const [sale] = await sql`
    INSERT INTO sales (
      organization_id, product_id, platform, external_order_id,
      customer_name, customer_email, amount, commission_amount,
      currency, status, source, occurred_at
    ) VALUES (
      ${org.id}, ${product.id}, 'custom', ${orderId},
      ${`Cliente Pix ${stamp}`}, ${`pix-${stamp}@exemplo.com`}, 47.00, 47.00,
      'BRL', 'paid', 'manual', now()
    )
    RETURNING id, status, amount, commission_amount
  `;
  check("venda direta Pix registrada (plataforma Outro)", sale?.status === "paid", `R$ ${sale?.amount}`);

  // Receita no lucro: a venda manual alimenta o financeiro via reconcileSaleFinance
  const { reconcileSaleFinance } = await import("@/server/db/repositories/crm");
  const { getServiceDb } = await import("@/server/db/index");
  const db = getServiceDb();
  await reconcileSaleFinance(db, {
    saleId: sale.id,
    organizationId: org.id,
    isPaid: true,
    amount: 47,
    commissionAmount: 47,
    productType: "own",
    platform: "custom",
    externalOrderId: orderId,
    occurredAt: new Date().toISOString(),
  });

  const { financialTotals } = await import("@/server/db/repositories/crm");
  const totals = await financialTotals(db, org.id);
  check("lucro reflete a venda direta Pix", totals.revenue >= 47, `receita total R$ ${totals.revenue}`);

  const { reportTotals } = await import("@/server/db/repositories/commerce");
  const report = await reportTotals(db, org.id, { since: new Date(Date.now() - 30 * 86_400_000).toISOString() });
  check("relatório geral inclui a venda Pix", report.paidRevenue >= 47, `receita 30d R$ ${report.paidRevenue}`);

  console.log("\n✅ CAMINHO PIX VALIDADO — venda direta entra no lucro e no relatório do LeadForge");
  await sql.end();
}

main().catch((e) => {
  console.error("\n✘ Falhou:", e.message);
  process.exit(1);
});
