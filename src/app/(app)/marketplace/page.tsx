import type { Metadata } from "next";
import Link from "next/link";
import { CircleDollarSign, Flame, ShoppingBag, Store, TrendingUp } from "lucide-react";

import { AffiliateButton } from "@/components/commerce/affiliate-button";
import { AiBadge } from "@/components/commerce/ai-badge";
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
import { listProductsWithHot } from "@/server/db/repositories/commerce";
import { COMMERCE_PLATFORMS } from "@/validators/commerce";

export const metadata: Metadata = {
  title: "Marketplace",
};

export default async function MarketplacePage() {
  const ctx = await requireOrgContext();

  const products = await withTenantDb(ctx.accessToken, (db) =>
    listProductsWithHot(db, ctx.organization.id)
  );
  const hotCount = products.filter((p) => p.isHot).length;
  const totalRecent = products.reduce((acc, p) => acc + p.recentSalesCount, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Store className="size-6 text-primary" aria-hidden="true" />
            Marketplace
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Os produtos mais vendidos da sua operação nos últimos 7 dias ficam marcados
            como <span className="font-semibold text-orange-400">HOT</span> — escolha um e
            gere seu link de afiliado rastreado.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/products/new">Cadastrar produto</Link>
        </Button>
      </div>

      {hotCount > 0 && (
        <Card className="border-orange-500/25 bg-gradient-to-r from-orange-500/10 via-card to-card">
          <CardContent className="flex items-center gap-3 py-4">
            <Flame className="size-6 shrink-0 text-orange-400" aria-hidden="true" />
            <p className="text-sm">
              <span className="font-semibold text-orange-300">{hotCount} produto(s) HOT</span>
              <span className="text-muted-foreground">
                {" "}
                — {totalRecent} venda(s) pagas nos últimos 7 dias. São os que mais estão
                convertendo agora.
              </span>
            </p>
          </CardContent>
        </Card>
      )}

      {products.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10">
              <Store className="size-6 text-primary" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold">Seu marketplace está vazio</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                Cadastre seus produtos (autorais ou de afiliado). Assim que as vendas
                começarem, os mais vendidos da semana sobem aqui com o selo HOT.
              </p>
            </div>
            <Button asChild className="mt-2">
              <Link href="/products/new">Cadastrar o primeiro produto</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="anim-stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {products.map(({ product, isHot, recentSalesCount, recentRevenue, totalSalesCount }) => {
            const platformLabel =
              COMMERCE_PLATFORMS.find((p) => p.value === product.platform)?.label ??
              product.platform;
            return (
              <Card
                key={product.id}
                className={
                  isHot
                    ? "relative overflow-hidden border-orange-500/30 bg-gradient-to-br from-orange-500/8 via-card to-card"
                    : undefined
                }
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base leading-snug">{product.name}</CardTitle>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {product.aiAssisted && <AiBadge />}
                      {isHot && (
                        <Badge className="anim-pulse-glow shrink-0 gap-1 border-orange-500/40 bg-orange-500/15 text-orange-300">
                          <Flame className="size-3" aria-hidden="true" />
                          HOT
                        </Badge>
                      )}
                    </div>
                  </div>
                  <CardDescription className="flex items-center gap-2">
                    <Badge variant="secondary">{platformLabel}</Badge>
                    <span>{product.type === "affiliate" ? "Afiliado" : "Autoral"}</span>
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-xs text-muted-foreground">Preço</p>
                      <p className="text-xl font-bold tracking-tight">
                        {product.price !== null ? formatCurrency(product.price) : "—"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-muted-foreground">Comissão</p>
                      <p className="text-sm font-semibold text-emerald-400">
                        {product.commissionPercent !== null
                          ? `${product.commissionPercent}%`
                          : "—"}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-secondary/40 px-2 py-2">
                      <p className="flex items-center justify-center gap-1 font-bold">
                        <TrendingUp className="size-3 text-emerald-400" aria-hidden="true" />
                        {recentSalesCount}
                      </p>
                      <p className="text-muted-foreground">7 dias</p>
                    </div>
                    <div className="rounded-lg bg-secondary/40 px-2 py-2">
                      <p className="flex items-center justify-center gap-1 font-bold">
                        <ShoppingBag className="size-3" aria-hidden="true" />
                        {totalSalesCount}
                      </p>
                      <p className="text-muted-foreground">total</p>
                    </div>
                    <div className="rounded-lg bg-secondary/40 px-2 py-2">
                      <p className="flex items-center justify-center gap-1 font-bold">
                        <CircleDollarSign className="size-3 text-emerald-400" aria-hidden="true" />
                      </p>
                      <p className="text-muted-foreground">
                        {recentRevenue > 0 ? formatCurrency(recentRevenue) : "R$ 0"}
                      </p>
                    </div>
                  </div>

                  <AffiliateButton productId={product.id} productName={product.name} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
