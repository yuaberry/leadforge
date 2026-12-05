import type { Metadata } from "next";
import Link from "next/link";
import {
  CircleDollarSign,
  FileBarChart,
  Receipt,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";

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
import { calculateFees, getPlanFees } from "@/lib/pricing";
import { requireOrgContext } from "@/server/auth/session";
import { withTenantDb } from "@/server/db/tenant";
import { reportByPlatform, reportTotals } from "@/server/db/repositories/commerce";
import { parseOrgSettings } from "@/validators/org";
import { COMMERCE_PLATFORMS } from "@/validators/commerce";

export const metadata: Metadata = {
  title: "Relatório geral",
};

const PERIODS = [
  { value: "7", label: "7 dias" },
  { value: "30", label: "30 dias" },
  { value: "90", label: "90 dias" },
  { value: "365", label: "12 meses" },
] as const;

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const ctx = await requireOrgContext();
  const sp = await searchParams;
  const period = PERIODS.some((p) => p.value === sp.period) ? sp.period! : "30";
  const since = new Date(Date.now() - Number(period) * 86_400_000).toISOString();

  const { totals, byPlatform, accountType } = await withTenantDb(ctx.accessToken, async (db) => {
    const [totals, byPlatform, orgRow] = await Promise.all([
      reportTotals(db, ctx.organization.id, { since }),
      reportByPlatform(db, ctx.organization.id, since),
      db.query.organizations.findFirst({
        where: (orgs, { eq }) => eq(orgs.id, ctx.organization.id),
        columns: { settings: true },
      }),
    ]);
    return {
      totals,
      byPlatform,
      accountType: parseOrgSettings(orgRow?.settings).accountType,
    };
  });

  const plan = getPlanFees(accountType);
  const fees = calculateFees(accountType, totals.paidCommission, totals.paidCount);
  const ticket = totals.paidCount > 0 ? totals.paidRevenue / totals.paidCount : 0;
  const refundRate =
    totals.paidCount + totals.refundedCount > 0
      ? (totals.refundedCount / (totals.paidCount + totals.refundedCount)) * 100
      : 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <FileBarChart className="size-6 text-primary" aria-hidden="true" />
            Relatório geral
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tudo o que foi vendido, comissões, taxas e reembolsos — para CNPJ e autônomo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <Button
              key={p.value}
              asChild
              size="sm"
              variant={period === p.value ? "default" : "outline"}
            >
              <Link href={`/reports?period=${p.value}`}>{p.label}</Link>
            </Button>
          ))}
          <Button asChild size="sm" variant="outline" className="gap-1.5">
            <a href={`/api/export/sales?since=${encodeURIComponent(since)}`} download>
              <Receipt className="size-3.5" aria-hidden="true" />
              Exportar CSV
            </a>
          </Button>
        </div>
      </div>

      {/* Totais do período */}
      <div className="anim-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-emerald-500/20 bg-emerald-500/5">
          <CardContent className="pt-6">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <CircleDollarSign className="size-3.5 text-emerald-400" aria-hidden="true" />
              Receita paga
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-emerald-400">
              {formatCurrency(totals.paidRevenue)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Ticket médio: {formatCurrency(ticket)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <ShoppingBag className="size-3.5" aria-hidden="true" />
              Vendas aprovadas
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight">{totals.paidCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {totals.pendingCount} pendente(s) no período
            </p>
          </CardContent>
        </Card>
        <Card className="border-violet-500/20 bg-violet-500/5">
          <CardContent className="pt-6">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <TrendingUp className="size-3.5 text-violet-400" aria-hidden="true" />
              Comissões
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-violet-300">
              {formatCurrency(totals.paidCommission)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Líquido após taxas: {formatCurrency(fees.netCommission)}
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
              {totals.refundedCount} pedido(s) · {refundRate.toFixed(1)}% de devolução
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Taxas do plano */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Taxas da sua conta</CardTitle>
              <CardDescription>{plan.description}</CardDescription>
            </div>
            <Badge variant="secondary">{plan.label}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-muted-foreground">Taxa de conversão</p>
              <p className="text-lg font-semibold">{plan.conversionFeePercent}%</p>
              <p className="text-xs text-muted-foreground">
                = {formatCurrency(fees.conversionFee)} no período
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Taxa por venda</p>
              <p className="text-lg font-semibold">{formatCurrency(plan.fixedFeePerSale)}</p>
              <p className="text-xs text-muted-foreground">
                × {totals.paidCount} vendas = {formatCurrency(fees.fixedFee)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total de taxas</p>
              <p className="text-lg font-semibold text-amber-400">
                {formatCurrency(fees.totalFee)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Comissão líquida</p>
              <p className="text-lg font-semibold text-emerald-400">
                {formatCurrency(fees.netCommission)}
              </p>
            </div>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Autônomos (pessoa física) têm taxa de conversão e por venda maiores que empresas
            com CNPJ. Ajuste o tipo da sua conta em Configurações → Organização.
          </p>
        </CardContent>
      </Card>

      {/* Por plataforma */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Por plataforma</CardTitle>
          <CardDescription>Vendas aprovadas no período, por checkout.</CardDescription>
        </CardHeader>
        <CardContent>
          {byPlatform.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhuma venda no período. As vendas entram automaticamente via webhook.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <th className="pb-2 pr-4 font-medium">Plataforma</th>
                    <th className="pb-2 pr-4 text-right font-medium">Vendas</th>
                    <th className="pb-2 pr-4 text-right font-medium">Receita</th>
                    <th className="pb-2 text-right font-medium">Comissão</th>
                  </tr>
                </thead>
                <tbody>
                  {byPlatform.map((row) => (
                    <tr key={row.platform} className="border-b border-border/40 last:border-0">
                      <td className="py-2.5 pr-4 font-medium">
                        {COMMERCE_PLATFORMS.find((p) => p.value === row.platform)?.label ??
                          row.platform}
                      </td>
                      <td className="py-2.5 pr-4 text-right">{row.paidCount}</td>
                      <td className="py-2.5 pr-4 text-right font-medium">
                        {formatCurrency(row.paidRevenue)}
                      </td>
                      <td className="py-2.5 text-right text-emerald-400">
                        {formatCurrency(row.paidCommission)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
