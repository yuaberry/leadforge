import type { Metadata } from "next";
import { BellRing, CheckCheck } from "lucide-react";

import { MarkAllReadButton } from "@/components/notifications/mark-all-read-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { requireOrgContext } from "@/server/auth/session";
import { withTenantDb } from "@/server/db/tenant";
import { listNotifications, countUnread } from "@/server/db/repositories/notifications";

export const metadata: Metadata = {
  title: "Notificações",
};

const TYPE_LABEL: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
  sale_approved: { label: "Venda aprovada", variant: "success" },
  sale_refunded: { label: "Reembolso", variant: "destructive" },
  goal_reached: { label: "Meta atingida", variant: "success" },
  campaign_batch: { label: "Campanha", variant: "secondary" },
  system: { label: "Sistema", variant: "secondary" },
};

export default async function NotificationsPage() {
  const ctx = await requireOrgContext();

  const { items, unread } = await withTenantDb(ctx.accessToken, async (db) => {
    const [items, unread] = await Promise.all([
      listNotifications(db, ctx.organization.id, 60),
      countUnread(db, ctx.organization.id),
    ]);
    return { items, unread };
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <BellRing className="size-6 text-primary" aria-hidden="true" />
            Notificações
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Vendas aprovadas, reembolsos, metas atingidas e o que acontece na sua operação —
            em tempo quase real. {unread > 0 ? `${unread} não lida(s).` : "Tudo em dia."}
          </p>
        </div>
        {unread > 0 && <MarkAllReadButton />}
      </div>

      {items.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10">
              <CheckCheck className="size-6 text-primary" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold">Nenhuma notificação ainda</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                Assim que uma venda for aprovada via webhook, você recebe o aviso aqui,
                por e-mail e no WhatsApp (conforme os canais configurados).
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const typeInfo = TYPE_LABEL[item.type] ?? TYPE_LABEL.system;
            return (
              <Card
                key={item.id}
                className={item.status === "unread" ? "border-primary/30 bg-primary/5" : undefined}
              >
                <CardContent className="flex items-start justify-between gap-4 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{item.title}</p>
                      <Badge variant={typeInfo.variant}>{typeInfo.label}</Badge>
                    </div>
                    {item.body && (
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                    )}
                    <p className="mt-1.5 text-xs text-muted-foreground/70">
                      {new Date(item.createdAt).toLocaleString("pt-BR")}
                    </p>
                  </div>
                  {item.status === "unread" && (
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Não lida" />
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
