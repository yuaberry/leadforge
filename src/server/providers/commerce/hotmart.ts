import {
  CommerceParseError,
  isJson,
  normalizeStatus,
  pickOccurredAt,
  pickString,
  pickUtm,
  type CommerceProvider,
  type Json,
  type SaleEvent,
} from "./types";

/**
 * Hotmart — parser Cloud API.
 *
 * O webhook oficial (hotmart) usa payload aninhado:
 *   data.purchase.order_id, data.purchase.price.value (CENTAVOS),
 *   data.purchase.commission.value, data.purchase.buyer.{name,email},
 *   data.purchase.tracking.utm_*, data.purchase.status.
 *
 * Estratégia: leitura direta dos caminhos canônicos (precisa — os aliases
 * genéricos "value"/"total" colidem entre price e commission no payload
 * aninhado) e fallback tolerante para payloads planos de plataformas
 * alternativas que reenviam o formato da Hotmart.
 *
 * ⚠️ Fixture representativo — validar contra payload real na conexão da conta
 * (nota em docs/PROGRESS.md).
 */

/** Lê um caminho "a.b.c" dentro do JSON aninhado. */
function readPath(obj: Json, path: string): unknown {
  let current: unknown = obj;
  for (const key of path.split(".")) {
    if (!isJson(current)) return undefined;
    current = current[key];
  }
  return current;
}

function centsToNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value / 100;
  if (typeof value === "string" && value.trim().length > 0) {
    const normalized = value.trim().replace(/[^\d.,-]/g, "").replace(",", ".");
    const num = Number(normalized);
    if (Number.isFinite(num) && num > 0) return num; // formato plano já vem em reais
  }
  return null;
}

function moneyFromPaths(obj: Json, paths: string[]): number | null {
  for (const path of paths) {
    const raw = readPath(obj, path);
    const num = centsToNumber(raw);
    if (num !== null) return num;
  }
  return null;
}

function stringFromPaths(obj: Json, paths: string[]): string | null {
  for (const path of paths) {
    const raw = readPath(obj, path);
    if (typeof raw === "string" && raw.trim().length > 0) return raw.trim();
    if (typeof raw === "number" && Number.isFinite(raw)) return String(raw);
  }
  return null;
}

/** Fallback plano: payload sem o envelope data.purchase (reenviadores). */
function parseFlat(payload: Json): SaleEvent | null {
  const externalOrderId = pickString(payload, ["order_id", "orderId", "id", "transaction_id"]);
  if (!externalOrderId) return null;

  const statusRaw = pickString(payload, ["status", "order_status", "payment_status"]);
  // Em payload plano, "total" já vem em reais (ex.: "97,50").
  const rawTotal = readPath(payload, "total") ?? readPath(payload, "amount");
  let amount: number | null = null;
  if (typeof rawTotal === "string" && rawTotal.trim().length > 0) {
    const num = Number(rawTotal.replace(/[^\d.,-]/g, "").replace(",", "."));
    amount = Number.isFinite(num) && num > 0 ? num : null;
  } else if (typeof rawTotal === "number" && Number.isFinite(rawTotal) && rawTotal > 0) {
    amount = rawTotal; // assumido reais em payload plano (sem sufixo _cents)
  }

  return {
    externalOrderId,
    status: normalizeStatus(statusRaw, "paid"),
    amount,
    commissionAmount: moneyFromPaths(payload, ["commission", "commission.value", "my_commission"]),
    currency: pickString(payload, ["currency", "currency_code"]) ?? "BRL",
    customerName:
      pickString(payload, ["customer_full_name", "buyer_name", "customer_name", "name"]) ?? null,
    customerEmail: pickString(payload, ["customer_email", "buyer_email", "email"]),
    externalProductId: pickString(payload, ["product_id", "productId", "offer_id"]),
    utm: pickUtm(payload),
    occurredAt: pickOccurredAt(payload, ["created_at", "approved_date", "purchase_date", "date"]),
  };
}

export const hotmartProvider: CommerceProvider = {
  platform: "hotmart",

  parseSaleEvent(payload: unknown): SaleEvent {
    if (!isJson(payload)) {
      throw new CommerceParseError("Payload Hotmart inválido");
    }

    const purchase = readPath(payload, "data.purchase");
    const isNested = isJson(purchase);

    const externalOrderId = stringFromPaths(
      payload,
      isNested
        ? ["data.purchase.order_id", "data.purchase.transaction", "order_id"]
        : ["order_id", "orderId", "transaction_id"]
    );
    if (!externalOrderId) {
      throw new CommerceParseError("Payload Hotmart sem order_id");
    }

    if (!isNested) {
      const flat = parseFlat(payload);
      if (flat) return flat;
      throw new CommerceParseError("Payload Hotmart sem order_id");
    }

    const statusRaw =
      stringFromPaths(payload, ["data.purchase.status", "data.purchase.purchase_status"]) ??
      pickString(payload, ["event", "type"]);
    const status = normalizeStatus(statusRaw, "paid");

    // price.value e commission.value vêm em CENTAVOS na Cloud API.
    const amount = moneyFromPaths(payload, [
      "data.purchase.price.value",
      "data.purchase.order_total",
      "data.purchase.total_order_value",
    ]);
    const commissionAmount = moneyFromPaths(payload, [
      "data.purchase.commission.value",
      "data.purchase.commission.my_commission",
      "data.purchase.commission.total_commission",
    ]);

    const buyerFirstName = stringFromPaths(payload, ["data.purchase.buyer.first_name"]);
    const buyerLastName = stringFromPaths(payload, ["data.purchase.buyer.last_name"]);
    const buyerFullName = stringFromPaths(payload, ["data.purchase.buyer.name"]);
    const joinedName = [buyerFirstName, buyerLastName].filter(Boolean).join(" ");
    const customerName = buyerFullName ?? (joinedName.length > 0 ? joinedName : null);

    return {
      externalOrderId,
      status,
      amount,
      commissionAmount,
      currency: stringFromPaths(payload, ["data.purchase.price.currency"]) ?? "BRL",
      customerName,
      customerEmail: stringFromPaths(payload, ["data.purchase.buyer.email"]),
      externalProductId: stringFromPaths(payload, [
        "data.purchase.product.id",
        "data.purchase.product_id",
        "data.purchase.offer.id",
      ]),
      utm: {
        source: stringFromPaths(payload, ["data.purchase.tracking.utm_source", "data.purchase.tracking.source"]),
        campaign: stringFromPaths(payload, ["data.purchase.tracking.utm_campaign", "data.purchase.tracking.campaign"]),
        content: stringFromPaths(payload, ["data.purchase.tracking.utm_content"]),
        term: stringFromPaths(payload, ["data.purchase.tracking.utm_term"]),
      },
      occurredAt: pickOccurredAt(payload, [
        "data.purchase.approved_date",
        "data.purchase.created_at",
        "data.purchase.purchase_date",
        "created_at",
      ]),
    };
  },
};
