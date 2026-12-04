"use server";

import { z } from "zod";

import { getServiceDb } from "@/server/db/index";
import { getLinkTokenByToken, getProduct, insertSale } from "@/server/db/repositories/commerce";
import { reconcileSaleFinance, addGoalContribution, markGoalReachedIfDue } from "@/server/db/repositories/crm";
import { computeAutoContribution } from "@/server/services/goals";
import { notifySaleApproved } from "@/server/services/notifications";
import { organizations } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { parseOrgSettings } from "@/validators/org";
import { normalizeEmail } from "@/lib/format";

type ConfirmState = { error?: string; success?: string } | null;

const confirmSchema = z.object({
  token: z.string().min(8),
  customerName: z.string().trim().min(2, "Informe seu nome").max(160),
  customerEmail: z.string().trim().email("E-mail inválido").max(200),
});

/**
 * Confirmação de pagamento Pix (o comprador clicou "Já paguei").
 *
 * A venda é registrada como PAGA na plataforma "Outro" (venda direta,
 * sem intermediário) e atribuída ao link rastreado da campanha — entrando
 * no lucro, nas metas e no relatório automaticamente. O vendedor é
 * notificado no app + e-mail/WhatsApp para conferir o recebimento.
 *
 * Anti-fraude: a confirmação do comprador é a prova declarada. O vendedor
 * confere o Pix na conta e pode cancelar se não recebeu (a venda fica
 * registrada para revisão).
 */
export async function confirmPixPaymentAction(
  _prev: ConfirmState,
  formData: FormData
): Promise<ConfirmState> {
  const parsed = confirmSchema.safeParse({
    token: String(formData.get("token") ?? ""),
    customerName: String(formData.get("customerName") ?? ""),
    customerEmail: String(formData.get("customerEmail") ?? ""),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const db = getServiceDb();
  const linkToken = await getLinkTokenByToken(db, parsed.data.token);
  if (!linkToken || !linkToken.active) {
    return { error: "Link de pagamento inválido ou expirado." };
  }

  const product = await getProduct(db, linkToken.organizationId, linkToken.productId);
  if (!product) {
    return { error: "Produto não encontrado." };
  }

  const externalOrderId = `PIX-${parsed.data.token.slice(0, 8).toUpperCase()}-${Date.now()}`;
  const occurredAt = new Date().toISOString();

  try {
    const sale = await insertSale(db, {
      organizationId: linkToken.organizationId,
      productId: product.id,
      platform: "custom",
      externalOrderId,
      customerName: parsed.data.customerName,
      customerEmail: parsed.data.customerEmail,
      customerEmailNormalized: normalizeEmail(parsed.data.customerEmail),
      amount: product.price,
      commissionAmount: product.price,
      currency: "BRL",
      status: "paid",
      source: "manual",
      utm: { source: "pix_direto", campaign: `lf_${linkToken.token}`, content: null, term: null },
      linkTokenId: linkToken.id,
      leadId: linkToken.leadId,
      occurredAt,
    });

    // Financeiro + metas (mesmo pós-processamento das vendas de webhook).
    await reconcileSaleFinance(db, {
      saleId: sale.id,
      organizationId: linkToken.organizationId,
      isPaid: true,
      amount: product.price,
      commissionAmount: product.price,
      productType: product.type,
      platform: "custom",
      externalOrderId,
      occurredAt,
    });

    const [org] = await db
      .select({ settings: organizations.settings })
      .from(organizations)
      .where(eq(organizations.id, linkToken.organizationId))
      .limit(1);
    const settings = parseOrgSettings(org?.settings);
    const { autoAllocatePercent, targetGoalId } = settings.goalSettings;
    if (autoAllocatePercent > 0 && targetGoalId && product.price !== null) {
      const contribution = computeAutoContribution(autoAllocatePercent, product.price, product.price);
      if (contribution > 0) {
        const result = await addGoalContribution(db, {
          organizationId: linkToken.organizationId,
          goalId: targetGoalId,
          amount: contribution,
          source: "auto_sale",
          saleId: sale.id,
        });
        if (result.inserted) {
          await markGoalReachedIfDue(db, linkToken.organizationId, targetGoalId);
        }
      }
    }

    // Notifica o vendedor (in-app + e-mail/WhatsApp) para conferir o Pix.
    await notifySaleApproved(db, {
      organizationId: linkToken.organizationId,
      platform: "Pix direto",
      amount: product.price,
      commissionAmount: product.price,
      externalOrderId,
      productName: product.name,
      customerName: parsed.data.customerName,
      paymentMethod: "Pix",
    });

    return { success: "Pagamento confirmado! Obrigado pela compra. O vendedor já foi avisado." };
  } catch (erro) {
    return { error: erro instanceof Error ? erro.message : "Erro ao confirmar o pagamento." };
  }
}
