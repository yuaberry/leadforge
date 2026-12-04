import { NextResponse, type NextRequest } from "next/server";

import { buildCheckoutUrl, resolvePublicLink } from "@/server/services/attribution";
import { getServiceDb } from "@/server/db/index";
import { organizations } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { parseOrgSettings } from "@/validators/org";

/**
 * Redirect público de link rastreado: /go/[token]
 * Registra o clique e redireciona ao checkout com UTMs de atribuição.
 *
 * CHECKOUT PIX DIRETO: se a organização configurou a chave Pix, o link
 * rastreado leva à página de pagamento Pix LOCAL (/pay/[token]) — a venda
 * entra direto no LeadForge, sem plataforma intermediária. Sem Pix
 * configurado, segue para o checkout externo (Kiwify etc.).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;

  let destination: string | null = null;
  let leadId: string | null = null;
  let tokenValue: string | null = null;

  try {
    const resolved = await resolvePublicLink(token);
    if (resolved) {
      tokenValue = resolved.linkToken.token;
      leadId = resolved.linkToken.leadId;

      // Se a org tem Pix configurado, o checkout é a página de pagamento
      // Pix local (venda direta). Caso contrário, checkout externo.
      let pixConfigured = false;
      try {
        const db = getServiceDb();
        const [org] = await db
          .select({ settings: organizations.settings })
          .from(organizations)
          .where(eq(organizations.id, resolved.linkToken.organizationId))
          .limit(1);
        const settings = parseOrgSettings(org?.settings);
        pixConfigured = Boolean(settings.pix.key);
      } catch {
        pixConfigured = false;
      }

      destination = pixConfigured
        ? new URL(`/pay/${resolved.linkToken.token}`, request.url).toString()
        : buildCheckoutUrl(resolved.product.checkoutUrl, {
            token: resolved.linkToken.token,
            leadId,
          });

      await resolved.logClick({
        ip:
          request.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
          request.headers.get("x-real-ip"),
        userAgent: request.headers.get("user-agent"),
        referrer: request.headers.get("referer"),
      });
    }
  } catch {
    // banco indisponível — segue sem log, sem quebrar o redirect
  }

  if (!destination || !tokenValue) {
    // link inválido/inativo — volta para a home
    return NextResponse.redirect(new URL("/", request.url), 302);
  }

  return NextResponse.redirect(destination, 302);
}
