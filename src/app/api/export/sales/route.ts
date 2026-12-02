import { NextResponse, type NextRequest } from "next/server";

import { withTenantDb } from "@/server/db/tenant";
import { and, desc, eq, sql } from "drizzle-orm";
import { products, sales } from "@/server/db/schema";

/**
 * Exportação das vendas da org (CSV) — usado pelo Relatório Geral.
 *   GET /api/export/sales?since=<ISO>
 *
 * Autenticado via cookie de sessão e escopado pela RLS da org ativa.
 */
export const runtime = "nodejs";

function toCsv(rows: Record<string, string | number | null>[]): string {
  if (rows.length === 0) return "id\n";
  const headers = Object.keys(rows[0]);
  const escape = (value: string | number | null) => {
    const text = value === null ? "" : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => escape(row[header])).join(",")),
  ].join("\n");
}

export async function GET(request: NextRequest) {
  const { requireOrgContext } = await import("@/server/auth/session");
  const ctx = await requireOrgContext();

  const since = request.nextUrl.searchParams.get("since") ?? "1970-01-01T00:00:00.000Z";

  const rows = await withTenantDb(ctx.accessToken, async (db) =>
    db
      .select({
        externalOrderId: sales.externalOrderId,
        platform: sales.platform,
        productName: products.name,
        customerName: sales.customerName,
        status: sales.status,
        amount: sales.amount,
        commissionAmount: sales.commissionAmount,
        currency: sales.currency,
        occurredAt: sales.occurredAt,
      })
      .from(sales)
      .leftJoin(products, eq(products.id, sales.productId))
      .where(and(eq(sales.organizationId, ctx.organization.id), sql`${sales.occurredAt} >= ${since}`))
      .orderBy(desc(sales.occurredAt))
      .limit(10_000)
  );

  const csv = toCsv(
    rows.map((row) => ({
      pedido: row.externalOrderId,
      plataforma: row.platform,
      produto: row.productName ?? "",
      cliente: row.customerName ?? "",
      status: row.status,
      valor: row.amount ?? 0,
      comissao: row.commissionAmount ?? 0,
      moeda: row.currency,
      data: row.occurredAt,
    }))
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leadforge-vendas-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
