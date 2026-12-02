/**
 * LEADFORGE — Tabela de taxas por tipo de conta.
 *
 * Modelo de negócio: o LeadForge cobra uma pequena taxa sobre a COMISSÃO
 * recebida (não sobre o valor bruto da venda), mais um valor fixo por venda.
 * Autônomos (pessoa física) têm taxa maior — cobrem o custo extra de
 * suporte e da menor escala típica.
 *
 * Valores de referência exibidos no app (settings/billing e /reports).
 * A cobrança em si é via Stripe (preparada em Phase 9) — estes valores são
 * o cálculo apresentado ao usuário no relatório, nunca uma cobrança real
 * automática escondida.
 */

import type { AccountType } from "@/types/org";

export type PlanFees = {
  label: string;
  description: string;
  /** % sobre a comissão recebida (taxa de conversão). */
  conversionFeePercent: number;
  /** Valor fixo por venda aprovada, em R$. */
  fixedFeePerSale: number;
};

export const PLAN_FEES: Record<AccountType, PlanFees> = {
  company: {
    label: "Empresa (CNPJ)",
    description: "Para quem opera com CNPJ: menor taxa por volume e emissão de NF.",
    conversionFeePercent: 2.9,
    fixedFeePerSale: 0.6,
  },
  individual: {
    label: "Autônomo (pessoa física)",
    description: "Para quem vende como autônomo: taxa de conversão e por venda maiores.",
    conversionFeePercent: 4.9,
    fixedFeePerSale: 1.0,
  },
};

export function getPlanFees(accountType: AccountType): PlanFees {
  return PLAN_FEES[accountType] ?? PLAN_FEES.individual;
}

/** Calcula as taxas do período a partir das comissões e do nº de vendas. */
export function calculateFees(
  accountType: AccountType,
  paidCommission: number,
  paidCount: number
): { conversionFee: number; fixedFee: number; totalFee: number; netCommission: number } {
  const fees = getPlanFees(accountType);
  const conversionFee = (paidCommission * fees.conversionFeePercent) / 100;
  const fixedFee = paidCount * fees.fixedFeePerSale;
  const totalFee = conversionFee + fixedFee;
  return {
    conversionFee,
    fixedFee,
    totalFee,
    netCommission: Math.max(0, paidCommission - totalFee),
  };
}
