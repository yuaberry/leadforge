import { NextResponse, type NextRequest } from "next/server";

import { getServiceDb } from "@/server/db/index";
import { getOrCreateSource, upsertCompany } from "@/server/db/repositories/leads";
import { getSourceProvider } from "@/server/providers/sources";

/**
 * CRON DIÁRIO de captação de empresas (atualização diária automática).
 *
 * Capta novas empresas por nicho e região (São Carlos, Brasil inteiro,
 * outros países) e adiciona novos leads conforme encontra — sem duplicar.
 * A deduplicação é feita por external_id (place_id / osm_id).
 *
 * POST /api/cron/discovery-daily com Authorization: Bearer CRON_SECRET
 * (agendar no Vercel Cron ou no cron do sistema a cada 24h).
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const DEFAULT_NICHES = [
  { keyword: "clínica odontológica", location: "São Carlos, SP" },
  { keyword: "academia", location: "São Carlos, SP" },
  { keyword: "restaurante", location: "São Carlos, SP" },
  { keyword: "imobiliária", location: "São Carlos, SP" },
  { keyword: "beleza", location: "São Carlos, SP" },
];

async function capturarDiario(organizationId: string): Promise<{ capturadas: number; detalhes: string[] }> {
  const db = getServiceDb();
  const provider = getSourceProvider();
  const source = await getOrCreateSource(db, organizationId, "Discovery diário", "discovery");
  const detalhes: string[] = [];
  let capturadas = 0;

  for (const nicho of DEFAULT_NICHES) {
    try {
      const result = await provider.searchCompanies({
        keyword: nicho.keyword,
        location: nicho.location,
        maxResults: 40,
      });

      for (const company of result.companies) {
        try {
          await upsertCompany(
            db,
            organizationId,
            {
              name: company.name,
              category: company.category,
              website: company.website,
              phone: company.phone,
              email: company.email ?? null,
              city: nicho.location.split(",")[0],
              state: "SP",
              country: "Brasil",
              addressLine: company.address,
              externalId: company.externalId,
            },
            source.id
          );
          capturadas++;
        } catch {
          // empresa duplicada ou inválida — ignora e segue
        }
      }
      detalhes.push(`${nicho.keyword}: ${result.companies.length} encontradas`);
    } catch (erro) {
      detalhes.push(`${nicho.keyword}: erro (${erro instanceof Error ? erro.message.slice(0, 80) : "desconhecido"})`);
    }
  }

  return { capturadas, detalhes };
}

export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  const organizationId = request.nextUrl.searchParams.get("org");
  if (!organizationId) {
    return NextResponse.json({ error: "Parâmetro 'org' obrigatório" }, { status: 400 });
  }

  const { capturadas, detalhes } = await capturarDiario(organizationId);
  return NextResponse.json({ ok: true, capturadas, detalhes });
}
