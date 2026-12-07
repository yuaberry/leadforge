"use server";

import { requireOrgContext } from "@/server/auth/session";
import { withTenantDb } from "@/server/db/tenant";
import { getProduct } from "@/server/db/repositories/commerce";
import { translateProduct, LANGUAGE_LABELS, type TargetLanguage } from "@/server/services/translate";

type TranslateState = {
  error?: string;
  result?: {
    language: string;
    name: string;
    description: string | null;
    targetAudience: string | null;
    sellingArguments: string[];
    mode: string;
  };
} | null;

/** Traduz a oferta do produto para o idioma de destino (ex.: vender para os EUA). */
export async function translateProductAction(
  _prev: TranslateState,
  formData: FormData
): Promise<TranslateState> {
  const ctx = await requireOrgContext();
  const productId = String(formData.get("productId") ?? "");
  const language = String(formData.get("language") ?? "en") as TargetLanguage;

  if (!LANGUAGE_LABELS[language]) {
    return { error: "Idioma de destino inválido." };
  }

  const product = await withTenantDb(ctx.accessToken, (db) =>
    getProduct(db, ctx.organization.id, productId)
  );
  if (!product) {
    return { error: "Produto não encontrado." };
  }

  try {
    const result = await translateProduct(
      {
        name: product.name,
        description: product.description,
        targetAudience: product.targetAudience,
        sellingArguments: product.sellingArguments as string[],
        category: product.category,
        niche: product.niche,
      },
      language
    );

    return {
      result: {
        language,
        name: result.name,
        description: result.description,
        targetAudience: result.targetAudience,
        sellingArguments: result.sellingArguments,
        mode: result.mode,
      },
    };
  } catch (erro) {
    return { error: erro instanceof Error ? erro.message : "Erro ao traduzir o produto." };
  }
}
