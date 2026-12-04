import "server-only";

/**
 * LEADFORGE — Checkout direto com Pix (sem intermediário).
 *
 * Gera o payload EMV "Pix Copia e Cola" no padrão do Banco Central
 * (BR Code / EMV QR). O comprador escaneia o QR ou cola o código no
 * app do banco e paga direto para a chave Pix do vendedor — sem
 * plataforma de infoprodutos no meio.
 *
 * Referência do formato: Banco Central do Brasil, especificação BR Code.
 */

/** Campo EMV: ID(2) + tamanho(2) + valor. */
function field(id: string, value: string): string {
  const length = String(value.length).padStart(2, "0");
  return `${id}${length}${value}`;
}

/** CRC16-CCITT (XModem) — o checksum final do payload Pix. */
function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export type PixChargeInput = {
  key: string;
  name: string;
  city: string;
  amount?: number | null;
  /** Identificador da cobrança (txid, máx. 25 chars alfanuméricos). */
  txid?: string;
};

/**
 * Monta o payload EMV "Pix Copia e Cola" válido.
 * amount null = valor livre (o comprador digita o valor no banco).
 */
export function buildPixPayload(input: PixChargeInput): string {
  const name = input.name.trim().slice(0, 25) || "Recebedor";
  const city = input.city.trim().slice(0, 15) || "Brasil";
  const txid = (input.txid ?? "LEADFORGE").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "LEADFORGE";

  const gui = field("00", "BR.GOV.BCB.PIX");
  const merchantAccount = field("26", `${gui}${field("01", input.key.trim())}`);

  let payload = "";
  payload += field("00", "01"); // Payload Format Indicator
  payload += field("01", input.amount != null ? "12" : "11"); // dinâmico se tiver valor
  payload += merchantAccount;
  payload += field("52", "0000"); // Merchant Category Code
  payload += field("53", "986"); // BRL
  if (input.amount != null && input.amount > 0) {
    payload += field("54", input.amount.toFixed(2));
  }
  payload += field("58", "BR");
  payload += field("59", name);
  payload += field("60", city);
  payload += field("62", field("05", txid));
  payload += "6304"; // início do CRC
  payload += crc16(payload);
  return payload;
}

/** Gera o QR code em data URL (SVG) a partir do payload Pix. */
export async function pixQrCodeDataUrl(payload: string): Promise<string> {
  const QRCode = await import("qrcode");
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 280,
    color: { dark: "#0a0e17", light: "#ffffff" },
  });
}
