"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { requireOrgContext } from "@/server/auth/session";
import { withTenantDb } from "@/server/db/tenant";
import { getProduct, insertLinkToken } from "@/server/db/repositories/commerce";

type AffiliateState = { error?: string; link?: string; label?: string } | null;

/**
 * Afiliação com um clique: gera o link de afiliado RASTREADO do produto
 * escolhido no Marketplace. O link /go/[token] registra cada clique e
 * atribui a venda à campanha quando o webhook chegar com utm_campaign lf_*.
 */
export async function affiliateProductAction(
  _prev: AffiliateState,
  formData: FormData
): Promise<AffiliateState> {
  const ctx = await requireOrgContext();
  const productId = String(formData.get("productId") ?? "");

  let token: string | null = null;
  let productName: string | null = null;

  try {
    await withTenantDb(ctx.accessToken, async (db) => {
      const product = await getProduct(db, ctx.organization.id, productId);
      if (!product) throw new Error("Produto não encontrado.");
      productName = product.name;

      const created = await insertLinkToken(db, {
        organizationId: ctx.organization.id,
        productId: product.id,
        label: "Marketplace — afiliação automática",
        token: randomBytes(12).toString("base64url"),
      });
      token = created.token;
    });
  } catch (erro) {
    return { error: erro instanceof Error ? erro.message : "Erro ao gerar o link de afiliado." };
  }

  const headerStore = await headers();
  const host = headerStore.get("host");
  const protocol = headerStore.get("x-forwarded-proto") ?? "http";
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? `${protocol}://${host}`;

  revalidatePath("/marketplace");
  return { link: `${origin}/go/${token}`, label: productName ?? "produto" };
}
