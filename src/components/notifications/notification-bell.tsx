"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";

import { showSystemNotification } from "@/components/notifications/push-manager";
import { cn } from "@/lib/utils";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  status: string;
  payload: Record<string, unknown>;
  createdAt: string;
};

const TYPE_ICON: Record<string, string> = {
  sale_approved: "🎉",
  sale_refunded: "↩️",
  goal_reached: "🏆",
  campaign_batch: "📨",
  system: "ℹ️",
};

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes}min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "ontem" : `${days}d`;
}

/**
 * Sino de notificações com atualização quase em tempo real.
 * Polling leve a cada 15s (endpoint /api/notifications sob RLS) — sem
 * websockets: simples, robusto e funciona em qualquer hospedagem.
 */
export function NotificationBell() {
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const prevUnread = useRef(0);

  const fetchNotifications = useCallback(async (silent = true) => {
    if (!silent) setLoading(true);
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { unread: number; items: NotificationItem[] };
      setUnread(data.unread);
      setItems(data.items);

      // Nova notificação chegou → dispara notificação do SO (celular/computador).
      if (data.unread > prevUnread.current && prevUnread.current >= 0 && data.items.length > 0) {
        const latest = data.items[0];
        void showSystemNotification(latest.title, latest.body ?? "", "/notifications");
      }
      prevUnread.current = data.unread;
    } catch {
      // Rede indisponível — o badge permanece no último estado conhecido.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
    const interval = setInterval(() => void fetchNotifications(), 15_000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  // Fecha o dropdown ao clicar fora
  useEffect(() => {
    if (!open) return;
    function handleClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  async function handleOpen() {
    setOpen((current) => !current);
    if (!open) {
      await fetchNotifications(false);
    }
  }

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    setUnread(0);
    setItems((current) => current.map((item) => ({ ...item, status: "read" })));
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={handleOpen}
        aria-label={unread > 0 ? `${unread} notificações não lidas` : "Notificações"}
        className={cn(
          "relative flex size-9 items-center justify-center rounded-lg border border-border/60 bg-secondary/40 text-muted-foreground transition-colors hover:border-border hover:text-foreground",
          unread > 0 && "border-primary/50 text-primary"
        )}
      >
        <Bell className={cn("size-4", unread > 0 && "animate-pulse")} aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gradient-to-r from-blue-500 to-violet-500 px-1 text-[10px] font-bold text-white shadow-md">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-50 w-[22rem] overflow-hidden rounded-xl border border-border bg-popover shadow-elevated">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <p className="text-sm font-semibold">Notificações</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 text-xs text-primary hover:underline"
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                Marcar lidas
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading && items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">Carregando…</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                Nenhuma notificação ainda. Quando uma venda for aprovada, ela aparece aqui.
              </p>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    "flex gap-3 border-b border-border/50 px-4 py-3 last:border-0",
                    item.status === "unread" && "bg-primary/5"
                  )}
                >
                  <span className="mt-0.5 text-base" aria-hidden="true">
                    {TYPE_ICON[item.type] ?? "ℹ️"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium leading-snug">{item.title}</p>
                    {item.body && (
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {item.body}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-muted-foreground/70">
                      {timeAgo(item.createdAt)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-border px-4 py-2.5 text-center text-xs font-medium text-primary hover:bg-secondary/50"
          >
            Ver todas as notificações
          </Link>
        </div>
      )}
    </div>
  );
}
