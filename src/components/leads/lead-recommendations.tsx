import { MapPin, Sparkles, TrendingUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { recommendLeads, type GeoLead, type GeoPreference } from "@/server/services/lead-recommendation";
import { withTenantDb } from "@/server/db/tenant";
import { leads, companies, contacts } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { parseOrgSettings } from "@/validators/org";

type SearchParams = { city?: string; state?: string; country?: string };

/**
 * Seção "Leads recomendados por IA" — os leads com maior chance de conversão
 * por área, região, cidade, estado e país, com a justificativa de cada um.
 */
export async function LeadRecommendations({
  organizationId,
  accessToken,
  orgSettings,
  filters,
}: {
  organizationId: string;
  accessToken: string;
  orgSettings: unknown;
  filters: SearchParams;
}) {
  const hasFilter = Boolean(filters.city || filters.state || filters.country);

  const rows = await withTenantDb(accessToken, async (db) =>
    db
      .select({
        id: leads.id,
        contactName: contacts.fullName,
        companyName: companies.name,
        companyCategory: companies.category,
        companyCity: companies.city,
        companyState: companies.state,
        companyCountry: companies.country,
        companyWebsite: companies.website,
        contactEmail: contacts.email,
        contactPhone: contacts.phone,
        rating: companies.rating,
        userRatingCount: companies.userRatingCount,
        leadScore: leads.score,
      })
      .from(leads)
      .leftJoin(companies, eq(companies.id, leads.companyId))
      .leftJoin(contacts, eq(contacts.id, leads.contactId))
      .where(eq(leads.organizationId, organizationId))
      .limit(200)
  );

  const settings = parseOrgSettings(orgSettings);
  const pref: GeoPreference = {
    city: filters.city ?? null,
    state: filters.state ?? null,
    country: filters.country ?? null,
    orgCategories: settings.categories,
  };

  const recommended = recommendLeads(rows as GeoLead[], pref).slice(0, 6);

  if (recommended.length === 0) return null;

  return (
    <Card className="border-violet-500/25 bg-gradient-to-br from-violet-500/8 via-card to-card">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="size-4 text-violet-400" aria-hidden="true" />
              Leads recomendados por IA
            </CardTitle>
            <CardDescription>
              Maior chance de conversão por área, região, cidade, estado e país.
              {hasFilter ? " Filtro geográfico aplicado." : " Use os filtros acima para refinar por geografia."}
            </CardDescription>
          </div>
          <Badge variant="secondary" className="shrink-0 gap-1">
            <TrendingUp className="size-3" aria-hidden="true" />
            {recommended.length} recomendados
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {recommended.map((lead) => (
            <div
              key={lead.id}
              className="rounded-xl border border-border/60 bg-card/60 p-3 transition-colors hover:border-violet-500/30"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {lead.companyName ?? lead.contactName ?? "Lead"}
                  </p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="size-3 shrink-0" aria-hidden="true" />
                    {[lead.companyCity, lead.companyState, lead.companyCountry]
                      .filter(Boolean)
                      .join(", ") || "Localização não informada"}
                  </p>
                </div>
                <Badge className="shrink-0 border-violet-500/40 bg-violet-500/15 text-violet-300">
                  {lead.recommendationScore}
                </Badge>
              </div>
              {lead.reasons.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-[11px] leading-relaxed text-muted-foreground">
                  {lead.reasons.slice(0, 3).map((reason) => (
                    <li key={reason}>• {reason}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
