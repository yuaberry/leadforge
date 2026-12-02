import "server-only";

import { and, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import * as schema from "@/server/db/schema";
import { organizationMembers, organizations, users } from "@/server/db/schema";
import { insertNotification } from "@/server/db/repositories/notifications";
import { getEmailProvider } from "@/server/providers/email";
import { getWhatsAppProvider } from "@/server/providers/whatsapp";
import { formatCurrency } from "@/lib/format";
import { parseOrgSettings } from "@/validators/org";

type AnyDb = PostgresJsDatabase<typeof schema>;

/**
 * LEADFORGE — Notificações ao vivo.
 *
 * Toda venda aprovada, meta atingida e evento relevante dispara:
 *   1. Notificação in-app (sino na topbar, atualização quase em tempo real);
 *   2. E-mail — se o canal e-mail estiver ativo na org;
 *   3. WhatsApp — se o canal WhatsApp estiver ativo E houver telefone de
 *      contato configurado;
 *   4. SMS — somente quando TWILIO_* estiver configurado (não prometido sem
 *      credenciais: o provider loga honestamente que está indisponível).
 *
 * O envio respeita os providers reais (Resend/Meta Cloud API). Sem chaves,
 * os providers rodam em MOCK honesto — a notificação in-app SEMPRE existe,
 * então a funcionalidade é testável de ponta a ponta localmente.
 */

type NotificationEvent = {
  type: "sale_approved" | "sale_refunded" | "goal_reached" | "campaign_batch" | "system";
  title: string;
  body: string;
  payload?: Record<string, unknown>;
};

/** Contato de destino: configuração da org → fallback e-mail do owner. */
async function resolveContact(db: AnyDb, organizationId: string) {
  const [org] = await db
    .select({ settings: organizations.settings })
    .from(organizations)
    .where(eq(organizations.id, organizationId))
    .limit(1);
  const settings = parseOrgSettings(org?.settings);

  let ownerEmail: string | null = null;
  const ownerPhone: string | null = null;
  const [owner] = await db
    .select({ email: users.email, fullName: users.fullName })
    .from(organizationMembers)
    .innerJoin(users, eq(users.id, organizationMembers.userId))
    .where(
      and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.role, "owner"))
    )
    .limit(1);
  ownerEmail = owner?.email ?? null;

  return {
    email: settings.contact.email ?? ownerEmail,
    phone: settings.contact.phone,
    channels: settings.channels,
    ownerName: owner?.fullName ?? null,
    ownerPhone,
  };
}

async function dispatch(db: AnyDb, organizationId: string, event: NotificationEvent) {
  // 1. In-app — sempre (é a base do sino na topbar)
  const notification = await insertNotification(db, {
    organizationId,
    type: event.type,
    title: event.title,
    body: event.body,
    channel: "in_app",
    payload: event.payload ?? {},
  });

  const contact = await resolveContact(db, organizationId);
  const delivered: { channel: string; ok: boolean; detail?: string }[] = [];

  // 2. E-mail
  if (contact.channels.email && contact.email) {
    const provider = getEmailProvider();
    const result = await provider.send({
      to: contact.email,
      from: process.env.EMAIL_FROM ?? "LeadForge <notificacoes@leadforge.app>",
      subject: event.title,
      text: event.body,
    });
    delivered.push({
      channel: "email",
      ok: result.ok,
      detail: result.ok ? `provider=${provider.kind}` : result.error.slice(0, 120),
    });
  }

  // 3. WhatsApp
  if (contact.channels.whatsapp && contact.phone) {
    const provider = getWhatsAppProvider();
    const result = await provider.sendText({ to: contact.phone, body: event.body });
    delivered.push({
      channel: "whatsapp",
      ok: result.ok,
      detail: result.ok ? `provider=${provider.kind}` : result.error.slice(0, 120),
    });
  }

  // 4. SMS — somente com credenciais Twilio configuradas.
  // Sem credenciais não há envio e nenhum provider falso é anunciado.
  if (process.env.TWILIO_ACCOUNT_SID && contact.phone) {
    delivered.push({
      channel: "sms",
      ok: false,
      detail: "SMS via Twilio ainda não implementado — credenciais presentes, integração pendente.",
    });
  }

  return { notification, delivered };
}

/** Venda aprovada: notifica com o valor, plataforma e forma de pagamento. */
export async function notifySaleApproved(
  db: AnyDb,
  params: {
    organizationId: string;
    platform: string;
    amount: number | null;
    commissionAmount: number | null;
    customerName?: string | null;
    paymentMethod?: string | null;
    externalOrderId: string;
    productName?: string | null;
  }
) {
  const platformLabel = params.platform.charAt(0).toUpperCase() + params.platform.slice(1);
  const value = params.amount !== null ? formatCurrency(params.amount) : "valor não informado";
  const commission =
    params.commissionAmount !== null && params.commissionAmount > 0
      ? ` Sua comissão: ${formatCurrency(params.commissionAmount)}.`
      : "";
  const payment = params.paymentMethod ? ` Forma de pagamento: ${params.paymentMethod}.` : "";

  return dispatch(db, params.organizationId, {
    type: "sale_approved",
    title: `🎉 Venda aprovada na ${platformLabel} — ${value}`,
    body:
      `Venda ${params.externalOrderId} aprovada com sucesso na ${platformLabel}.` +
      (params.productName ? ` Produto: ${params.productName}.` : "") +
      (params.customerName ? ` Cliente: ${params.customerName}.` : "") +
      payment +
      commission,
    payload: {
      platform: params.platform,
      amount: params.amount,
      commissionAmount: params.commissionAmount,
      externalOrderId: params.externalOrderId,
      productName: params.productName ?? null,
    },
  });
}

/** Meta atingida: celebração + notificação multicanal. */
export async function notifyGoalReached(
  db: AnyDb,
  params: { organizationId: string; goalName: string; targetAmount: number }
) {
  return dispatch(db, params.organizationId, {
    type: "goal_reached",
    title: `🏆 Meta atingida: ${params.goalName}`,
    body: `Você alcançou a meta "${params.goalName}" (${formatCurrency(params.targetAmount)}). Cada venda te aproximou desse sonho. Parabéns!`,
    payload: { goalName: params.goalName, targetAmount: params.targetAmount },
  });
}

/** Reembolso: mantém o usuário informado do que saiu da receita. */
export async function notifySaleRefunded(
  db: AnyDb,
  params: { organizationId: string; platform: string; amount: number | null; externalOrderId: string }
) {
  const platformLabel = params.platform.charAt(0).toUpperCase() + params.platform.slice(1);
  return dispatch(db, params.organizationId, {
    type: "sale_refunded",
    title: `↩️ Reembolso na ${platformLabel}`,
    body: `A venda ${params.externalOrderId} foi reembolsada (${params.amount !== null ? formatCurrency(params.amount) : "valor não informado"}). A receita já foi ajustada no seu dashboard de lucro.`,
    payload: params,
  });
}

export { dispatch as dispatchNotification };
