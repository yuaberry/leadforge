import { NextResponse } from "next/server";

import { requireOrgContext } from "@/server/auth/session";
import { withTenantDb } from "@/server/db/tenant";
import { leads } from "@/server/db/schema";
import { eq, sql } from "drizzle-orm";

/** GET /api/leads/count — total de leads da org (atualização em tempo real). */
export async function GET() {
  const ctx = await requireOrgContext();

  const [row] = await withTenantDb(ctx.accessToken, (db) =>
    db
      .select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(leads)
      .where(eq(leads.organizationId, ctx.organization.id))
  );

  return NextResponse.json({ total: Number(row?.total ?? 0) });
}
