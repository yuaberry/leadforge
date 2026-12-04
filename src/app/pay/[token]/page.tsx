import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ConfirmPixForm } from "@/components/commerce/confirm-pix-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { buildPixPayload, pixQrCodeDataUrl } from "@/server/services/pix";
import { getServiceDb } from "@/server/db/index";
import { getLinkTokenByToken, getProduct } from "@/server/db/repositories/commerce";
import { organizations } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { parseOrgSettings } from "@/validators/org";

export const metadata: Metadata = {
  title: "Pagamento com Pix",
};

/**
 * Página pública de pagamento direto com Pix (sem intermediário).
 * O comprador escaneia o QR ou cola o código, paga no app do banco e
 * confirma — a venda entra automaticamente no LeadForge.
 */
export default async function PayPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = getServiceDb();

  const linkToken = await getLinkTokenByToken(db, token);
  if (!linkToken || !linkToken.active) notFound();

  const product = await getProduct(db, linkToken.organizationId, linkToken.productId);
  if (!product) notFound();

  const [org] = await db
    .select({ settings: organizations.settings, name: organizations.name })
    .from(organizations)
    .where(eq(organizations.id, linkToken.organizationId))
    .limit(1);
  const settings = parseOrgSettings(org?.settings);

  if (!settings.pix.key) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-xl font-bold">Pagamento indisponível</h1>
        <p className="text-sm text-muted-foreground">
          O vendedor ainda não configurou a chave Pix para receber pagamentos diretos.
        </p>
      </div>
    );
  }

  const txid = `LF${token.slice(0, 12).toUpperCase()}`;
  const payload = buildPixPayload({
    key: settings.pix.key,
    name: settings.pix.name ?? org?.name ?? "Vendedor",
    city: settings.pix.city ?? "Brasil",
    amount: product.price,
    txid,
  });
  const qrDataUrl = await pixQrCodeDataUrl(payload);

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="bg-grid absolute inset-0" aria-hidden="true" />
      <div className="bg-aurora absolute inset-0" aria-hidden="true" />

      <Card className="glass-strong relative w-full max-w-md shadow-elevated">
        <CardHeader className="pb-4 text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-400 text-xl font-bold text-white shadow-lg shadow-emerald-500/25">
            ₱
          </div>
          <CardTitle className="text-xl">Pague com Pix</CardTitle>
          <CardDescription>
            {product.name}
            {product.price !== null && (
              <span className="mt-1 block text-2xl font-bold text-emerald-400">
                {formatCurrency(product.price)}
              </span>
            )}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {/* QR Code */}
          <div className="flex justify-center rounded-xl border border-border/60 bg-white p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt={`QR Code Pix para pagar ${formatCurrency(product.price ?? 0)}`}
              width={240}
              height={240}
              className="size-60"
            />
          </div>

          <div className="rounded-lg border border-border/60 bg-secondary/40 p-3 text-center">
            <p className="text-xs text-muted-foreground">Beneficiário</p>
            <p className="font-semibold">{settings.pix.name ?? org?.name ?? "Vendedor"}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {product.price !== null
                ? `Valor: ${formatCurrency(product.price)}`
                : "Valor livre — você escolhe"}
            </p>
          </div>

          {/* Pix copia e cola */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">Pix copia e cola</p>
            <code className="block max-h-24 overflow-y-auto break-all rounded-lg border border-border/60 bg-background/70 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
              {payload}
            </code>
            <p className="text-[11px] text-muted-foreground">
              Abra o app do seu banco, escolha Pix → QR Code ou Copia e Cola e confirme.
            </p>
          </div>

          {/* Confirmação de pagamento */}
          <ConfirmPixForm token={token} productName={product.name} />
        </CardContent>
      </Card>
    </div>
  );
}
