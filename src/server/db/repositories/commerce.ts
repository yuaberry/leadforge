import "server-only";

import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { and as drizzleAnd, eq as drizzleEq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import * as schema from "@/server/db/schema";
import {
  linkTokens,
  products,
  sales,
} from "@/server/db/schema";

type AnyDb = PostgresJsDatabase<typeof schema>;

// ---------- Products ----------

/**
 * Lista os produtos com o contador de vendas pagas.
 *
 * ⚠️ O contador vem de query separada: em `sql` cru o Drizzle renderiza a
 *    coluna SEM a tabela, e "id" dentro da subquery resolvia para sales.id —
 *    o contador saía sempre 0.
 */
export async function listProducts(db: AnyDb, organizationId: string) {
  const productRows = await db
    .select()
    .from(products)
    .where(eq(products.organizationId, organizationId))
    .orderBy(desc(products.updatedAt));

  if (productRows.length === 0) return [];

  const salesCounts = await db
    .select({
      productId: sales.productId,
      total: sql<number>`count(*)`.mapWith(Number),
    })
    .from(sales)
    .where(
      and(
        eq(sales.organizationId, organizationId),
        inArray(
          sales.productId,
          productRows.map((product) => product.id)
        ),
        eq(sales.status, "paid")
      )
    )
    .groupBy(sales.productId);

  const countByProduct = new Map(salesCounts.map((row) => [row.productId, Number(row.total)]));

  return productRows.map((product) => ({
    product,
    salesCount: countByProduct.get(product.id) ?? 0,
  }));
}

export async function getProduct(db: AnyDb, organizationId: string, productId: string) {
  const [product] = await db
    .select()
    .from(products)
    .where(and(eq(products.organizationId, organizationId), eq(products.id, productId)))
    .limit(1);
  return product ?? null;
}

export async function insertProduct(
  db: AnyDb,
  values: typeof products.$inferInsert
): Promise<typeof products.$inferSelect> {
  const [product] = await db.insert(products).values(values).returning();
  return product;
}

export async function updateProduct(
  db: AnyDb,
  organizationId: string,
  productId: string,
  patch: Partial<typeof products.$inferInsert>
): Promise<void> {
  await db
    .update(products)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(and(eq(products.organizationId, organizationId), eq(products.id, productId)));
}

// ---------- Integrações ----------

export async function insertIntegration(
  db: AnyDb,
  values: typeof schema.commerceIntegrations.$inferInsert
) {
  const [integration] = await db.insert(schema.commerceIntegrations).values(values).returning();
  return integration;
}

export async function listIntegrations(db: AnyDb, organizationId: string) {
  return db
    .select()
    .from(schema.commerceIntegrations)
    .where(eq(schema.commerceIntegrations.organizationId, organizationId))
    .orderBy(desc(schema.commerceIntegrations.createdAt));
}

/** Roteamento de webhook: token único → integração. */
export async function getIntegrationByToken(db: AnyDb, platform: string, token: string) {
  const [integration] = await db
    .select()
    .from(schema.commerceIntegrations)
    .where(
      and(
        eq(schema.commerceIntegrations.webhookToken, token),
        eq(schema.commerceIntegrations.platform, platform as "kiwify")
      )
    )
    .limit(1);
  return integration ?? null;
}

// ---------- Link tokens ----------

export async function insertLinkToken(
  db: AnyDb,
  values: typeof linkTokens.$inferInsert
): Promise<typeof linkTokens.$inferSelect> {
  const [token] = await db.insert(linkTokens).values(values).returning();
  return token;
}

export async function getLinkTokenByToken(db: AnyDb, token: string) {
  const [row] = await db
    .select()
    .from(linkTokens)
    .where(eq(linkTokens.token, token))
    .limit(1);
  return row ?? null;
}

export async function listLinkTokens(db: AnyDb, organizationId: string, productId?: string) {
  const conditions = [eq(linkTokens.organizationId, organizationId)];
  if (productId) conditions.push(eq(linkTokens.productId, productId));
  return db
    .select()
    .from(linkTokens)
    .where(and(...conditions))
    .orderBy(desc(linkTokens.createdAt));
}

export async function setLinkTokenActive(
  db: AnyDb,
  organizationId: string,
  tokenId: string,
  active: boolean
): Promise<void> {
  await db
    .update(linkTokens)
    .set({ active })
    .where(and(eq(linkTokens.organizationId, organizationId), eq(linkTokens.id, tokenId)));
}

export async function recordLinkClick(
  db: AnyDb,
  values: typeof schema.linkClicks.$inferInsert
): Promise<void> {
  await db.insert(schema.linkClicks).values(values);
  await db
    .update(linkTokens)
    .set({ clickCount: sql`${linkTokens.clickCount} + 1` })
    .where(eq(linkTokens.id, values.linkTokenId));
}

/**
 * Link rastreado por (lead, produto) — criado uma vez e reutilizado em
 * mensagens da IA (F4) e campanhas (F6). Idempotente.
 */
export async function findOrCreateLeadLinkToken(
  db: AnyDb,
  organizationId: string,
  leadId: string,
  productId: string | null
): Promise<string | null> {
  if (!productId) return null;

  const [existing] = await db
    .select()
    .from(linkTokens)
    .where(
      drizzleAnd(
        drizzleEq(linkTokens.organizationId, organizationId),
        drizzleEq(linkTokens.leadId, leadId),
        drizzleEq(linkTokens.productId, productId)
      )
    )
    .limit(1);

  if (existing) return existing.token;

  const { randomBytes } = await import("node:crypto");
  const [created] = await db
    .insert(linkTokens)
    .values({
      organizationId,
      productId,
      leadId,
      label: "Mensagem automática",
      token: randomBytes(12).toString("base64url"),
    })
    .returning();
  return created.token;
}

// ---------- Sales ----------

export async function insertSale(
  db: AnyDb,
  values: typeof sales.$inferInsert
): Promise<typeof sales.$inferSelect> {
  const [sale] = await db.insert(sales).values(values).returning();
  return sale;
}

export async function updateSale(
  db: AnyDb,
  saleId: string,
  patch: Partial<typeof sales.$inferInsert>
): Promise<void> {
  await db
    .update(sales)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(eq(sales.id, saleId));
}

export async function findSaleByExternalOrderId(
  db: AnyDb,
  organizationId: string,
  platform: string,
  externalOrderId: string
) {
  const [sale] = await db
    .select()
    .from(sales)
    .where(
      and(
        eq(sales.organizationId, organizationId),
        eq(sales.platform, platform as "kiwify"),
        eq(sales.externalOrderId, externalOrderId)
      )
    )
    .limit(1);
  return sale ?? null;
}

export async function listSales(
  db: AnyDb,
  organizationId: string,
  filters: { page: number; pageSize: number; productId?: string }
) {
  const conditions = [eq(sales.organizationId, organizationId)];
  if (filters.productId) conditions.push(eq(sales.productId, filters.productId));

  const rows = await db
    .select({
      sale: sales,
      productName: products.name,
      tokenLabel: linkTokens.label,
    })
    .from(sales)
    .leftJoin(products, eq(products.id, sales.productId))
    .leftJoin(linkTokens, eq(linkTokens.id, sales.linkTokenId))
    .where(and(...conditions))
    .orderBy(desc(sales.occurredAt))
    .limit(filters.pageSize)
    .offset((filters.page - 1) * filters.pageSize);

  const [totals] = await db
    .select({ total: count() })
    .from(sales)
    .where(and(...conditions));

  return { items: rows, total: Number(totals?.total ?? 0) };
}

export async function salesTotals(db: AnyDb, organizationId: string) {
  const [row] = await db
    .select({
      paidCount: sql<number>`count(*) filter (where ${sales.status} = 'paid')`.mapWith(Number),
      paidCommission: sql<number>`coalesce(sum(${sales.commissionAmount}) filter (where ${sales.status} = 'paid'), 0)`.mapWith(
        Number
      ),
      paidRevenue: sql<number>`coalesce(sum(${sales.amount}) filter (where ${sales.status} = 'paid'), 0)`.mapWith(
        Number
      ),
      refundedCount: sql<number>`count(*) filter (where ${sales.status} = 'refunded')`.mapWith(
        Number
      ),
    })
    .from(sales)
    .where(eq(sales.organizationId, organizationId));
  return (
    row ?? { paidCount: 0, paidCommission: 0, paidRevenue: 0, refundedCount: 0 }
  );
}

// ---------- Dashboard por plataforma (Kiwify, Kirvano, Hotmart...) ----------

export type PlatformStats = {
  platform: string;
  integrationCount: number;
  paidCount: number;
  paidRevenue: number;
  paidCommission: number;
  refundedCount: number;
  refundedAmount: number;
  lastSaleAt: string | null;
};

/** Agregados por plataforma — o card de cada checkout conectada. */
export async function salesByPlatform(db: AnyDb, organizationId: string): Promise<PlatformStats[]> {
  const rows = await db
    .select({
      platform: sales.platform,
      paidCount: sql<number>`count(*) filter (where ${sales.status} = 'paid')`.mapWith(Number),
      paidRevenue: sql<number>`coalesce(sum(${sales.amount}) filter (where ${sales.status} = 'paid'), 0)`.mapWith(Number),
      paidCommission: sql<number>`coalesce(sum(${sales.commissionAmount}) filter (where ${sales.status} = 'paid'), 0)`.mapWith(Number),
      refundedCount: sql<number>`count(*) filter (where ${sales.status} = 'refunded')`.mapWith(Number),
      refundedAmount: sql<number>`coalesce(sum(${sales.amount}) filter (where ${sales.status} = 'refunded'), 0)`.mapWith(Number),
      lastSaleAt: sql<string | null>`max(${sales.occurredAt}) filter (where ${sales.status} = 'paid')`,
    })
    .from(sales)
    .where(eq(sales.organizationId, organizationId))
    .groupBy(sales.platform);

  // Integrações cadastradas (contagem separada — tabelas diferentes).
  const integrationRows = await db
    .select({ platform: schema.commerceIntegrations.platform, total: sql<number>`count(*)`.mapWith(Number) })
    .from(schema.commerceIntegrations)
    .where(eq(schema.commerceIntegrations.organizationId, organizationId))
    .groupBy(schema.commerceIntegrations.platform);

  const integrationByPlatform = new Map(integrationRows.map((r) => [r.platform, Number(r.total)]));

  return rows.map((row) => ({
    platform: row.platform,
    integrationCount: integrationByPlatform.get(row.platform) ?? 0,
    paidCount: Number(row.paidCount),
    paidRevenue: Number(row.paidRevenue),
    paidCommission: Number(row.paidCommission),
    refundedCount: Number(row.refundedCount),
    refundedAmount: Number(row.refundedAmount),
    lastSaleAt: row.lastSaleAt,
  }));
}

/** Série mensal de receita paga por plataforma (últimos N meses). */
export async function revenueByPlatformMonthly(
  db: AnyDb,
  organizationId: string,
  months = 6
): Promise<{ month: string; [platform: string]: string | number | null }[]> {
  const since = new Date();
  since.setMonth(since.getMonth() - months);
  since.setDate(1);
  since.setHours(0, 0, 0, 0);

  const rows = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${sales.occurredAt}), 'YYYY-MM')`,
      platform: sales.platform,
      revenue: sql<number>`coalesce(sum(${sales.amount}), 0)`.mapWith(Number),
    })
    .from(sales)
    .where(
      and(
        eq(sales.organizationId, organizationId),
        eq(sales.status, "paid"),
        sql`${sales.occurredAt} >= ${since.toISOString()}`
      )
    )
    .groupBy(sql`date_trunc('month', ${sales.occurredAt})`, sales.platform)
    .orderBy(sql`date_trunc('month', ${sales.occurredAt})`);

  // Matriz mês × plataforma (meses sem venda ficam com 0).
  const monthKeys = [...new Set(rows.map((r) => r.month))].sort();
  const platformKeys = [...new Set(rows.map((r) => r.platform))].sort();

  return monthKeys.map((month) => {
    const point: { month: string; [platform: string]: string | number | null } = { month };
    for (const platform of platformKeys) {
      point[platform] = rows.find((r) => r.month === month && r.platform === platform)?.revenue ?? 0;
    }
    return point;
  });
}

/** Últimas vendas com nome da plataforma para a tabela do dashboard. */
export async function listRecentSalesByPlatform(
  db: AnyDb,
  organizationId: string,
  limit = 8
) {
  return db
    .select({
      id: sales.id,
      platform: sales.platform,
      status: sales.status,
      amount: sales.amount,
      commissionAmount: sales.commissionAmount,
      customerName: sales.customerName,
      productName: products.name,
      occurredAt: sales.occurredAt,
    })
    .from(sales)
    .leftJoin(products, eq(products.id, sales.productId))
    .where(eq(sales.organizationId, organizationId))
    .orderBy(desc(sales.occurredAt))
    .limit(limit);
}

// ---------- Marketplace / Produtos HOT ----------

export type ProductWithHot = {
  product: typeof products.$inferSelect;
  /** Vendas pagas nos últimos 7 dias (o critério do badge HOT). */
  recentSalesCount: number;
  /** Vendas pagas totais (histórico). */
  totalSalesCount: number;
  /** Receita paga nos últimos 7 dias. */
  recentRevenue: number;
  /** HOT = top 3 por vendas recentes (e com pelo menos 1 venda no período). */
  isHot: boolean;
};

/**
 * Produtos com ranking de vendas recentes (7 dias) — alimenta o Marketplace
 * e o badge HOT em /products. HOT = os 3 mais vendidos da última semana.
 */
export async function listProductsWithHot(db: AnyDb, organizationId: string): Promise<ProductWithHot[]> {
  const productRows = await db
    .select()
    .from(products)
    .where(and(eq(products.organizationId, organizationId), eq(products.status, "active")))
    .orderBy(desc(products.updatedAt));

  if (productRows.length === 0) return [];

  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const ids = productRows.map((p) => p.id);

  const counts = await db
    .select({
      productId: sales.productId,
      recentCount: sql<number>`count(*) filter (where ${sales.occurredAt} >= ${since})`.mapWith(Number),
      recentRevenue: sql<number>`coalesce(sum(${sales.amount}) filter (where ${sales.occurredAt} >= ${since}), 0)`.mapWith(Number),
      totalCount: sql<number>`count(*)`.mapWith(Number),
    })
    .from(sales)
    .where(
      and(
        eq(sales.organizationId, organizationId),
        inArray(sales.productId, ids),
        eq(sales.status, "paid")
      )
    )
    .groupBy(sales.productId);

  const byProduct = new Map(counts.map((row) => [row.productId, row]));

  const base = productRows.map((product) => {
    const row = byProduct.get(product.id);
    return {
      product,
      recentSalesCount: Number(row?.recentCount ?? 0),
      totalSalesCount: Number(row?.totalCount ?? 0),
      recentRevenue: Number(row?.recentRevenue ?? 0),
      isHot: false,
    };
  });

  // HOT = os 3 primeiros por vendas recentes (com pelo menos 1 venda).
  const ranked = [...base].sort((a, b) => b.recentSalesCount - a.recentSalesCount);
  const hotIds = new Set(
    ranked.filter((p) => p.recentSalesCount > 0).slice(0, 3).map((p) => p.product.id)
  );

  return base
    .map((p) => ({ ...p, isHot: hotIds.has(p.product.id) }))
    .sort((a, b) => {
      if (a.isHot !== b.isHot) return a.isHot ? -1 : 1;
      return b.recentSalesCount - a.recentSalesCount;
    });
}

// ---------- Relatório geral por período ----------

export type ReportPeriod = { since: string; until?: string };

/** Totais do período: vendas, receita, comissões, reembolsos. */
export async function reportTotals(db: AnyDb, organizationId: string, period: ReportPeriod) {
  const conditions = [
    eq(sales.organizationId, organizationId),
    sql`${sales.occurredAt} >= ${period.since}`,
  ];
  if (period.until) conditions.push(sql`${sales.occurredAt} <= ${period.until}`);

  const [row] = await db
    .select({
      paidCount: sql<number>`count(*) filter (where ${sales.status} = 'paid')`.mapWith(Number),
      paidRevenue: sql<number>`coalesce(sum(${sales.amount}) filter (where ${sales.status} = 'paid'), 0)`.mapWith(Number),
      paidCommission: sql<number>`coalesce(sum(${sales.commissionAmount}) filter (where ${sales.status} = 'paid'), 0)`.mapWith(Number),
      refundedCount: sql<number>`count(*) filter (where ${sales.status} = 'refunded')`.mapWith(Number),
      refundedAmount: sql<number>`coalesce(sum(${sales.amount}) filter (where ${sales.status} = 'refunded'), 0)`.mapWith(Number),
      pendingCount: sql<number>`count(*) filter (where ${sales.status} = 'pending')`.mapWith(Number),
    })
    .from(sales)
    .where(and(...conditions));

  return (
    row ?? {
      paidCount: 0,
      paidRevenue: 0,
      paidCommission: 0,
      refundedCount: 0,
      refundedAmount: 0,
      pendingCount: 0,
    }
  );
}

/** Totais por plataforma dentro do período — breakdown do relatório. */
export async function reportByPlatform(db: AnyDb, organizationId: string, since: string) {
  return db
    .select({
      platform: sales.platform,
      paidCount: sql<number>`count(*) filter (where ${sales.status} = 'paid')`.mapWith(Number),
      paidRevenue: sql<number>`coalesce(sum(${sales.amount}) filter (where ${sales.status} = 'paid'), 0)`.mapWith(Number),
      paidCommission: sql<number>`coalesce(sum(${sales.commissionAmount}) filter (where ${sales.status} = 'paid'), 0)`.mapWith(Number),
    })
    .from(sales)
    .where(and(eq(sales.organizationId, organizationId), sql`${sales.occurredAt} >= ${since}`))
    .groupBy(sales.platform);
}
