import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CircleDollarSign,
  Plug,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";

import { PlatformRevenueChart } from "@/components/charts/platform-charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { requireOrgContext } from "@/server/auth/session";
import { withTenantDb } from "@/server/db/tenant";
import {
  listIntegrations,
  listRecentSalesByPlatform,
  revenueByPlatformMonthly,
  salesByPlatform,
  type PlatformStats,
} from "@/server/db/repositories/commerce";
import { COMMERCE_PLATFORMS } from "@/validators/commerce";

export const metadata: Metadata = {
  title: "Plataformas",
};

const PLATFORM_BRAND: Record<string, { label: string; accent: string; ring: string }> = {
  kiwify: { label: "Kiwify", accent: "text-lime-300", ring: "border-lime-500/25 bg-lime-500/5" },
  kirvano: { label: "Kirvano", accent: "text-violet-300", ring: "border-violet-500/25 bg-violet-500/5" },
  hotmart: { label: "Hotmart", accent: "text-orange-300", ring: "border-orange-500/25 bg-orange-500/5" },
  eduzz: { label: "Eduzz", accent: "text-sky-300", ring: "border-sky-500/25 bg-sky-500/5" },
  braip: { label: "Braip", accent: "text-amber-300", ring: "border-amber-500/25 bg-amber-500/5" },
  monetizze: { label: "Monetizze", accent: "text-teal-300", ring: "border-teal-500/25 bg-teal-500/5" },
  custom: { label: "Outro", accent: "text-slate-300", ring: "border-slate-500/25 bg-slate-500/5" },
};

function platformLabel(platform: string): string {
  return PLATFORM_BRAND[platform]?.label ?? COMMERCE_PLATFORMS.find((p) => p.value === platform)?.label ?? platform;
}

function platformClasses(platform: string): string {
  return PLATFORM_BRAND[platform]?.ring ?? "border-border bg-card";
}

const SALE_STATUS_LABEL: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
  paid: { label: "Paga", variant: "success" },
  pending: { label: "Pendente", variant: "warning" },
  refunded: { label: "Reembolsada", variant: "destructive" },
  chargedback: { label: "Chargeback", variant: "destructive" },
  canceled: { label: "Cancelada", variant: "secondary" },
};

function relativeDate(iso: string | null): string {
  if (!iso) return "—";
  const diffMs = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diffMs / 86_400_000);
  if (days <= 0) return "hoje";
  if (days === 1) return "ontem";
  if (days < 30) return `${days} dias atrás`;
  const months = Math.floor(days / 30);
  return months === 1 ? "1 mês atrás" : `${months} meses atrás`;
}

export default async function PlatformsPage() {
  const ctx = await requireOrgContext();

  const { stats, monthly, integrations, recent } = await withTenantDb(ctx.accessToken, async (db) => {
    const [stats, monthly, integrations, recent] = await Promise.all([
      salesByPlatform(db, ctx.organization.id),
      revenueByPlatformMonthly(db, ctx.organization.id, 6),
      listIntegrations(db, ctx.organization.id),
      listRecentSalesByPlatform(db, ctx.organization.id, 8),
    ]);
    return { stats, monthly, integrations, recent };
  });

  const integrationsByPlatform = new Map<string, number>();
  for (const integration of integrations) {
    integrationsByPlatform.set(integration.platform, (integrationsByPlatform.get(integration.platform) ?? 0) + 1);
  }

  // Plataformas com integração OU vendas — em ordem fixa do catálogo.
  const activePlatforms = COMMERCE_PLATFORMS.filter(
    (p) => integrationsByPlatform.has(p.value) || stats.some((s) => s.platform === p.value)
  );

  const totals: PlatformStats = {
    platform: "all",
    integrationCount: integrations.length,
    paidCount: stats.reduce((acc, s) => acc + s.paidCount, 0),
    paidRevenue: stats.reduce((acc, s) => acc + s.paidRevenue, 0),
    paidCommission: stats.reduce((acc, s) => acc + s.paidCommission, 0),
    refundedCount: stats.reduce((acc, s) => acc + s.refundedCount, 0),
    refundedAmount: stats.reduce((acc, s) => acc + s.refundedAmount, 0),
    lastSaleAt:
      stats
        .map((s) => s.lastSaleAt)
        .filter((v): v is string => Boolean(v))
        .sort()
        .at(-1) ?? null,
  };

  const ticket = totals.paidCount > 0 ? totals.paidRevenue / totals.paidCount : 0;
  const hasAnything = activePlatforms.length > 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Plataformas conectadas</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Desempenho de cada checkout — Kiwify, Kirvano, Hotmart e afins. As vendas
            entram sozinhas via webhook.
          </p>
        </div>
        <Button asChild variant="outline" className="gap-2">
          <Link href="/integrations">
            <Plug className="size-4" aria-hidden="true" />
            Gerenciar integrações
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      {!hasAnything ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10">
              <Plug className="size-6 text-primary" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold">Nenhuma plataforma conectada</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                Conecte um checkout (Kiwify, Kirvano, Hotmart…) e as vendas começam a cair
                aqui automaticamente via webhook.
              </p>
            </div>
            <Button asChild className="mt-2">
              <Link href="/integrations">
                <Plug className="size-4" aria-hidden="true" />
                Conectar a primeira plataforma
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Resumo geral */}
          <div className="anim-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card className="border-emerald-500/20 bg-emerald-500/5">
              <CardContent className="pt-6">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <CircleDollarSign className="size-3.5 text-emerald-400" aria-hidden="true" />
                  Receita paga (todas)
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-emerald-400">
                  {formatCurrency(totals.paidRevenue)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Comissão: {formatCurrency(totals.paidCommission)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <ShoppingBag className="size-3.5" aria-hidden="true" />
                  Vendas pagas
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight">{totals.paidCount}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Ticket médio: {formatCurrency(ticket)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Reembolsos
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-red-400">
                  {formatCurrency(totals.refundedAmount)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {totals.refundedCount} pedido(s) reembolsado(s)
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Plug className="size-3.5" aria-hidden="true" />
                  Plataformas ativas
                </p>
                <p className="mt-1 text-2xl font-bold tracking-tight">{activePlatforms.length}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {totals.lastSaleAt ? `Última venda ${relativeDate(totals.lastSaleAt)}` : "Sem vendas ainda"}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Gráfico — receita mensal por plataforma */}
          {monthly.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="size-4 text-primary" aria-hidden="true" />
                  Receita mensal por plataforma
                </CardTitle>
                <CardDescription>Últimos 6 meses — apenas vendas pagas.</CardDescription>
              </CardHeader>
              <CardContent>
                <PlatformRevenueChart data={monthly} />
              </CardContent>
            </Card>
          )}

          {/* Cards por plataforma */}
          <div>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Por plataforma
            </h2>
            <div className="anim-stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {activePlatforms.map((p) => {
                const stat = stats.find((s) => s.platform === p.value);
                const integrationCount = integrationsByPlatform.get(p.value) ?? 0;
                const paidCount = stat?.paidCount ?? 0;
                const revenue = stat?.paidRevenue ?? 0;
                const commission = stat?.paidCommission ?? 0;
                const refunded = stat?.refundedCount ?? 0;
                const refundRate = paidCount + refunded > 0 ? (refunded / (paidCount + refunded)) * 100 : 0;
                const brand = PLATFORM_BRAND[p.value];

                return (
                  <Card key={p.value} className={platformClasses(p.value)}>
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className={`text-base ${brand?.accent ?? ""}`}>
                          {platformLabel(p.value)}
                        </CardTitle>
                        <Badge variant={integrationCount > 0 ? "success" : "secondary"}>
                          {integrationCount > 0
                            ? `${integrationCount} integração(ões)`
                            : "sem integração"}
                        </Badge>
                      </div>
                      <CardDescription>
                        {stat?.lastSaleAt
                          ? `Última venda ${relativeDate(stat.lastSaleAt)}`
                          : "Aguardando a primeira venda"}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-end justify-between">
                        <div>
                          <p className="text-xs text-muted-foreground">Receita paga</p>
                          <p className="text-xl font-bold tracking-tight">
                            {formatCurrency(revenue)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">Comissão</p>
                          <p className="text-sm font-semibold text-emerald-400">
                            {formatCurrency(commission)}
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="rounded-lg bg-background/60 px-2 py-2">
                          <p className="font-bold">{paidCount}</p>
                          <p className="text-muted-foreground">vendas</p>
                        </div>
                        <div className="rounded-lg bg-background/60 px-2 py-2">
                          <p className="font-bold text-red-400">{refunded}</p>
                          <p className="text-muted-foreground">reembolsos</p>
                        </div>
                        <div className="rounded-lg bg-background/60 px-2 py-2">
                          <p className="font-bold">{refundRate.toFixed(1)}%</p>
                          <p className="text-muted-foreground">taxa devol.</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Últimas vendas */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Últimas vendas</CardTitle>
              <CardDescription>Todos os checkouts, da mais recente para a mais antiga.</CardDescription>
            </CardHeader>
            <CardContent>
              {recent.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhuma venda registrada ainda.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
                        <th className="pb-2 pr-4 font-medium">Plataforma</th>
                        <th className="pb-2 pr-4 font-medium">Produto</th>
                        <th className="pb-2 pr-4 font-medium">Cliente</th>
                        <th className="pb-2 pr-4 font-medium">Status</th>
                        <th className="pb-2 pr-4 text-right font-medium">Valor</th>
                        <th className="pb-2 text-right font-medium">Comissão</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((sale) => {
                        const statusInfo = SALE_STATUS_LABEL[sale.status] ?? {
                          label: sale.status,
                          variant: "secondary" as const,
                        };
                        return (
                          <tr key={sale.id} className="border-b border-border/40 last:border-0">
                            <td className="py-2.5 pr-4">
                              <span className={`font-medium ${PLATFORM_BRAND[sale.platform]?.accent ?? ""}`}>
                                {platformLabel(sale.platform)}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4 text-muted-foreground">
                              {sale.productName ?? "—"}
                            </td>
                            <td className="py-2.5 pr-4 text-muted-foreground">
                              {sale.customerName ?? "—"}
                            </td>
                            <td className="py-2.5 pr-4">
                              <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                            </td>
                            <td className="py-2.5 pr-4 text-right font-medium">
                              {formatCurrency(sale.amount ?? 0)}
                            </td>
                            <td className="py-2.5 text-right text-emerald-400">
                              {formatCurrency(sale.commissionAmount ?? 0)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
