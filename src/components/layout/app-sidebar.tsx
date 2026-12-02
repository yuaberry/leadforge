"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2,
  CircleDollarSign,
  FileBarChart,
  Flame,
  Inbox,
  KanbanSquare,
  LineChart,
  LayoutDashboard,
  CreditCard,
  Lock,
  ScrollText,
  Magnet,
  MessageCircle,
  Plug,
  Search,
  Send,
  Store,
  Target,
  TrendingUp,
  Upload,
  UserRound,
  Users,
  Wallet,
  ListTodo,
  Settings,
  Sparkles,
} from "lucide-react";

import { Logo } from "@/components/layout/logo";
import { ORG_ROLES, type MemberRoleKey } from "@/lib/constants";
import { cn } from "@/lib/utils";

const NAV_GROUPS: { label: string; items: { href: string; label: string; icon: typeof LayoutDashboard }[] }[] = [
  {
    label: "Operação",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/inbox", label: "Inbox", icon: Inbox },
      { href: "/leads", label: "Leads", icon: UserRound },
      { href: "/companies", label: "Empresas", icon: Building2 },
      { href: "/pipeline", label: "Pipeline", icon: KanbanSquare },
      { href: "/tasks", label: "Tarefas", icon: ListTodo },
    ],
  },
  {
    label: "Dinheiro",
    items: [
      { href: "/products", label: "Produtos", icon: CircleDollarSign },
      { href: "/marketplace", label: "Marketplace", icon: Flame },
      { href: "/sales", label: "Vendas", icon: TrendingUp },
      { href: "/platforms", label: "Plataformas", icon: Store },
      { href: "/profit", label: "Lucro", icon: Wallet },
      { href: "/goals", label: "Metas", icon: Target },
      { href: "/reports", label: "Relatórios", icon: FileBarChart },
      { href: "/analytics", label: "Analytics", icon: LineChart },
    ],
  },
  {
    label: "Crescimento",
    items: [
      { href: "/campaigns", label: "Campanhas", icon: Send },
      { href: "/discovery", label: "Discovery", icon: Search },
      { href: "/integrations", label: "Integrações", icon: Plug },
      { href: "/capture", label: "Captura", icon: Magnet },
      { href: "/import", label: "Importar CSV", icon: Upload },
    ],
  },
  {
    label: "Configurações",
    items: [
      { href: "/settings/users", label: "Membros", icon: Users },
      { href: "/settings/email", label: "E-mail", icon: Inbox },
      { href: "/settings/whatsapp", label: "WhatsApp", icon: MessageCircle },
      { href: "/settings/suppression", label: "Suppression", icon: ListTodo },
      { href: "/settings/ai", label: "IA & Scoring", icon: Sparkles },
      { href: "/settings/billing", label: "Billing", icon: CreditCard },
      { href: "/settings/audit", label: "Auditoria", icon: ScrollText },
      { href: "/settings/organization", label: "Organização", icon: Settings },
    ],
  },
];

/** Estados futuros — exibidos honestamente como indisponíveis, com a fase do plano. */
const COMING_SOON: { label: string; phase: string; icon: typeof Inbox }[] = [];

export function AppSidebar({
  role,
  plan,
}: {
  role: string;
  plan: string;
}) {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
      <div className="flex h-16 items-center border-b border-sidebar-border px-6">
        <Logo />
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto p-4 pb-8">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/40">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150",
                      active
                        ? "bg-gradient-to-r from-primary/15 via-primary/8 to-transparent text-foreground"
                        : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground"
                    )}
                  >
                    {/* Indicador do item ativo — barra com gradiente da marca */}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-1 left-0 w-[3px] rounded-full bg-gradient-to-b from-blue-400 via-violet-400 to-cyan-300"
                      />
                    )}
                    <item.icon
                      className={cn(
                        "size-4 shrink-0 transition-colors",
                        active ? "text-primary" : "text-muted-foreground/70 group-hover:text-foreground"
                      )}
                      aria-hidden="true"
                    />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}

        {COMING_SOON.length > 0 && (
          <div>
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/40">
              Em breve
            </p>
            <div className="space-y-0.5">
              {COMING_SOON.map((item) => (
                <div
                  key={item.label}
                  className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground/40"
                  title={`Chega na ${item.phase}`}
                >
                  <Lock className="size-3.5" aria-hidden="true" />
                  <span className="flex-1">{item.label}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold">
                    {item.phase}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </nav>

      <div className="border-t border-sidebar-border p-4">
        <div className="relative overflow-hidden rounded-xl border border-primary/20 bg-gradient-to-br from-primary/12 via-card to-card p-3.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-6 -top-6 size-20 rounded-full bg-primary/15 blur-2xl"
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold capitalize">{plan}</p>
            <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-secondary-foreground">
              {ORG_ROLES[role as MemberRoleKey] ?? role}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
            Plano da organização ativa
          </p>
        </div>
      </div>
    </aside>
  );
}
