import "server-only";

/**
 * LEADFORGE — IA de recomendação de leads por GEOGRAFIA.
 *
 * Recomenda os leads com maior chance de conversão por área, região,
 * cidade, estado e país, combinando:
 *   1. Fit geográfico (proximidade/mercado da oferta do usuário);
 *   2. Fit com o produto (segment_match com as categorias da org);
 *   3. Sinais de qualidade (presença digital, rating, contato válido).
 *
 * Determinístico e auditável (funciona sem OPENROUTER_API_KEY — a IA real
 * enriquece com OpenRouter quando configurada).
 */

export type GeoLead = {
  id: string;
  contactName: string | null;
  companyName: string | null;
  companyCategory: string | null;
  companyCity: string | null;
  companyState: string | null;
  companyCountry: string | null;
  companyWebsite: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  rating: number | null;
  userRatingCount: number | null;
  leadScore: number | null;
};

export type GeoPreference = {
  /** Cidade alvo (ex.: "São Paulo"). */
  city?: string | null;
  /** Estado/UF alvo (ex.: "SP"). */
  state?: string | null;
  /** País alvo (ex.: "Brasil", "Estados Unidos"). */
  country?: string | null;
  /** Categorias/nicho da oferta (ex.: ["Saúde", "Educação"]). */
  orgCategories: string[];
};

export type RecommendedLead = GeoLead & {
  recommendationScore: number;
  reasons: string[];
};

/**
 * Pontua um lead por chance de conversão considerando geografia + produto.
 * O score combina o score de nascimento do lead com o fit geográfico e o
 * fit com as categorias da oferta do usuário.
 */
export function scoreLeadByGeo(lead: GeoLead, pref: GeoPreference): RecommendedLead {
  const reasons: string[] = [];
  let score = lead.leadScore ?? 40;

  // --- Fit geográfico ---
  if (pref.city && lead.companyCity) {
    if (lead.companyCity.toLowerCase() === pref.city.toLowerCase()) {
      score += 25;
      reasons.push(`Mesma cidade (${lead.companyCity}) — mercado local da oferta`);
    } else {
      score -= 5;
    }
  }
  if (pref.state && lead.companyState) {
    if (lead.companyState.toLowerCase() === pref.state.toLowerCase()) {
      score += 15;
      reasons.push(`Mesmo estado (${lead.companyState})`);
    }
  }
  if (pref.country && lead.companyCountry) {
    const country = lead.companyCountry.toLowerCase();
    if (country === pref.country.toLowerCase()) {
      score += 10;
      reasons.push(`Mesmo país (${lead.companyCountry})`);
    } else {
      score -= 10;
      reasons.push(`País diferente (${lead.companyCountry}) — requer adaptação da oferta`);
    }
  }

  // --- Fit com as categorias da oferta ---
  if (lead.companyCategory && pref.orgCategories.length > 0) {
    const cat = lead.companyCategory.toLowerCase();
    const match = pref.orgCategories.some((c) => cat.includes(c.toLowerCase()));
    if (match) {
      score += 20;
      reasons.push(`Nicho alinhado à oferta (${lead.companyCategory})`);
    }
  }

  // --- Sinais de qualidade ---
  if (lead.companyWebsite) {
    score += 10;
    reasons.push("Tem site próprio (presença digital)");
  }
  if (lead.rating !== null && lead.rating >= 4) {
    score += 8;
    reasons.push(`Boa avaliação (${lead.rating.toFixed(1)})`);
  }
  if (lead.userRatingCount !== null && lead.userRatingCount >= 20) {
    score += 6;
    reasons.push(`${lead.userRatingCount} avaliações (empresa estabelecida)`);
  }
  if (lead.contactEmail || lead.contactPhone) {
    score += 8;
    reasons.push("Contato direto válido para abordagem");
  }

  return {
    ...lead,
    recommendationScore: Math.max(0, Math.min(100, Math.round(score))),
    reasons,
  };
}

/**
 * Recomenda os leads com maior chance de conversão por geografia + produto.
 * Retorna ordenado por recommendationScore desc (melhores primeiro).
 */
export function recommendLeads(leads: GeoLead[], pref: GeoPreference): RecommendedLead[] {
  return leads
    .map((lead) => scoreLeadByGeo(lead, pref))
    .sort((a, b) => b.recommendationScore - a.recommendationScore);
}
