import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import * as schema from "@/server/db/schema";
import { notifications } from "@/server/db/schema";

type AnyDb = PostgresJsDatabase<typeof schema>;

export type NotificationRow = typeof notifications.$inferSelect;

/** Últimas notificações da org (in-app), mais recentes primeiro. */
export async function listNotifications(
  db: AnyDb,
  organizationId: string,
  limit = 12
): Promise<NotificationRow[]> {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.organizationId, organizationId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

export async function countUnread(db: AnyDb, organizationId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`count(*)`.mapWith(Number) })
    .from(notifications)
    .where(
      and(eq(notifications.organizationId, organizationId), eq(notifications.status, "unread"))
    );
  return Number(row?.total ?? 0);
}

export async function insertNotification(
  db: AnyDb,
  input: {
    organizationId: string;
    type: string;
    title: string;
    body?: string | null;
    channel?: string;
    payload?: Record<string, unknown>;
  }
): Promise<NotificationRow> {
  const [row] = await db
    .insert(notifications)
    .values({
      organizationId: input.organizationId,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      channel: input.channel ?? "in_app",
      status: "unread",
      payload: input.payload ?? {},
    })
    .returning();
  return row;
}

export async function markAllRead(db: AnyDb, organizationId: string): Promise<void> {
  await db
    .update(notifications)
    .set({ status: "read", readAt: new Date().toISOString() })
    .where(
      and(eq(notifications.organizationId, organizationId), eq(notifications.status, "unread"))
    );
}

export async function markRead(
  db: AnyDb,
  organizationId: string,
  notificationId: string
): Promise<void> {
  await db
    .update(notifications)
    .set({ status: "read", readAt: new Date().toISOString() })
    .where(
      and(eq(notifications.id, notificationId), eq(notifications.organizationId, organizationId))
    );
}
