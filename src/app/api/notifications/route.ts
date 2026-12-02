import { NextResponse } from "next/server";

import { requireOrgContext } from "@/server/auth/session";
import { withTenantDb } from "@/server/db/tenant";
import {
  countUnread,
  listNotifications,
  markAllRead,
  markRead,
} from "@/server/db/repositories/notifications";

/** GET /api/notifications — últimas + contagem de não lidas (sino da topbar). */
export async function GET() {
  const ctx = await requireOrgContext();

  const { items, unread } = await withTenantDb(ctx.accessToken, async (db) => {
    const [items, unread] = await Promise.all([
      listNotifications(db, ctx.organization.id, 12),
      countUnread(db, ctx.organization.id),
    ]);
    return { items, unread };
  });

  return NextResponse.json({
    unread,
    items: items.map((item) => ({
      id: item.id,
      type: item.type,
      title: item.title,
      body: item.body,
      status: item.status,
      payload: item.payload,
      createdAt: item.createdAt,
    })),
  });
}

/** POST /api/notifications — marca todas como lidas, ou uma específica. */
export async function POST(request: Request) {
  const ctx = await requireOrgContext();
  const body = (await request.json().catch(() => ({}))) as { id?: string };

  await withTenantDb(ctx.accessToken, async (db) => {
    if (body.id) {
      await markRead(db, ctx.organization.id, body.id);
    } else {
      await markAllRead(db, ctx.organization.id);
    }
  });

  return NextResponse.json({ ok: true });
}
