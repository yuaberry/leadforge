import {
  SourceProviderError,
  type CompanySearchQuery,
  type RawCompany,
  type SearchResultPage,
  type SourceProvider,
} from "./types";

/**
 * LEADFORGE — OpenStreetMap / Overpass API (FONTE GRATUITA).
 *
 * Alternativa ao Google Places pago: o Overpass API consulta o OpenStreetMap
 * (dados abertos, gratuitos) e devolve empresas por nicho e região — nome,
 * endereço, site, telefone. Sem chave de API, sem custo.
 *
 * Limites honestos:
 *  - O OSM não tem e-mails da maioria das empresas. Para conseguir contato,
 *    o app usa o SITE da empresa para extrair o e-mail público de contato
 *    (respeito a robots.txt e LGPD — apenas contatos públicos de empresas,
 *    nunca de pessoas físicas).
 *  - Rate limit: o Overpass pede uso moderado; o app faz 1 requisição por
 *    busca (nunca loops de scraping).
 */

/**
 * Mirrors do Overpass (o endpoint público principal fica sobrecarregado
 * com frequência — "502 queue full"). O app tenta cada um com retry e
 * backoff exponencial antes de falhar com uma mensagem honesta.
 */
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
];

/** Mapa de nicho → tags OSM (shop/amenity/office). */
const NICHE_TAGS: Record<string, string> = {
  dentist: '["amenity"="dentist"]',
  odontolog: '["amenity"="dentist"]',
  clinic: '["amenity"="clinic"]',
  restaurant: '["amenity"="restaurant"]',
  restaurante: '["amenity"="restaurant"]',
  gym: '["leisure"="fitness_centre"]',
  academia: '["leisure"="fitness_centre"]',
  fitness: '["leisure"="fitness_centre"]',
  pharmacy: '["amenity"="pharmacy"]',
  farmacia: '["amenity"="pharmacy"]',
  school: '["amenity"="school"]',
  escola: '["amenity"="school"]',
  lawyer: '["office"="lawyer"]',
  advocacia: '["office"="lawyer"]',
  accountant: '["office"="accountant"]',
  contabilidade: '["office"="accountant"]',
  realestate: '["office"="estate_agent"]',
  imobiliaria: '["office"="estate_agent"]',
  beauty: '["shop"="beauty"]',
  beleza: '["shop"="beauty"]',
  salon: '["shop"="beauty"]',
  hotel: '["tourism"="hotel"]',
  pousada: '["tourism"="guest_house"]',
  cafe: '["amenity"="cafe"]',
  bakery: '["shop"="bakery"]',
  confeitaria: '["shop"="bakery"]',
  veterinarian: '["amenity"="veterinary"]',
  veterinario: '["amenity"="veterinary"]',
  pet: '["shop"="pet"]',
  carwash: '["amenity"="car_wash"]',
  mechanic: '["shop"="car_repair"]',
  mecanica: '["shop"="car_repair"]',
  optician: '["shop"="optician"]',
  otica: '["shop"="optician"]',
  jewelry: '["shop"="jewelry"]',
  joalheria: '["shop"="jewelry"]',
  florist: '["shop"="florist"]',
  floricultura: '["shop"="florist"]',
};

function nicheToOsmTag(keyword: string): string {
  const lower = keyword.toLowerCase();
  for (const [key, tag] of Object.entries(NICHE_TAGS)) {
    if (lower.includes(key)) return tag;
  }
  return '["name"~"."]'; // fallback genérico: qualquer estabelecimento com nome
}

/** Converte um elemento OSM em RawCompany (campos permitidos). */
function osmToCompany(element: Record<string, unknown>): RawCompany | null {
  const tags = (element.tags ?? {}) as Record<string, string>;
  const name = tags.name?.trim();
  if (!name) return null;

  const addressParts = [
    tags["addr:street"],
    tags["addr:housenumber"],
    tags["addr:suburb"] ?? tags["addr:neighbourhood"],
    tags["addr:city"],
    tags["addr:state"],
  ].filter(Boolean);
  const address = addressParts.length > 0 ? addressParts.join(", ") : null;

  const website = tags.website ?? tags["contact:website"] ?? tags.url ?? null;
  const phone =
    tags.phone ?? tags["contact:phone"] ?? tags["phone:mobile"] ?? tags["contact:mobile"] ?? null;

  // E-mail público de contato (quando disponível no OSM — muitos não têm).
  const email =
    tags.email ?? tags["contact:email"] ?? tags["contact:email:public"] ?? null;

  return {
    sourceId: "openstreetmap",
    externalId: `osm-${element.type}-${element.id}`,
    name,
    address,
    phone,
    website,
    category: tags.amenity ?? tags.shop ?? tags.office ?? tags.leisure ?? tags.tourism ?? null,
    rating: null, // OSM não tem avaliações
    userRatingCount: null,
    email,
  };
}

async function fetchOverpass(query: string, endpoint: string): Promise<Record<string, unknown>[]> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "LeadForge/1.0 (discovery; contato: dev@leadforge.app)",
    },
    body: `data=${encodeURIComponent(query)}`,
    signal: AbortSignal.timeout(45_000),
  });

  if (!response.ok) {
    throw new SourceProviderError(`Overpass ${response.status} (${new URL(endpoint).hostname})`);
  }

  const data = (await response.json()) as { elements?: Record<string, unknown>[] };
  return data.elements ?? [];
}

async function searchOverpass(query: CompanySearchQuery): Promise<SearchResultPage> {
  const tag = nicheToOsmTag(query.keyword);
  const location = query.location.trim();
  const limit = Math.min(query.maxResults, 60);

  // Consulta Overpass QL: estabelecimentos do nicho na região (cidade).
  const overpassQuery = `
[out:json][timeout:40];
area["name"="${location}"]["boundary"="administrative"]->.a;
(
  node${tag}(area.a);
  way${tag}(area.a);
);
out body ${limit};
`.trim();

  let lastError: Error | null = null;

  // Tenta cada mirror com backoff exponencial (o público fica sobrecarregado).
  for (let attempt = 0; attempt < OVERPASS_ENDPOINTS.length; attempt++) {
    const endpoint = OVERPASS_ENDPOINTS[attempt];
    try {
      if (attempt > 0) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
      }
      const elements = await fetchOverpass(overpassQuery, endpoint);
      const companies = elements.map(osmToCompany).filter((c): c is RawCompany => c !== null);
      return { companies, nextPageToken: null };
    } catch (erro) {
      lastError = erro instanceof Error ? erro : new Error(String(erro));
      // Tenta o próximo mirror.
    }
  }

  throw new SourceProviderError(
    `Não foi possível consultar o OpenStreetMap agora (${lastError?.message ?? "indisponível"}). ` +
      "O serviço público do Overpass fica sobrecarregado — tente novamente em instantes ou " +
      "importe uma lista de empresas (CSV) com proveniência."
  );
}

export const openStreetMapProvider: SourceProvider = {
  sourceId: "openstreetmap",
  label: "OpenStreetMap (gratuito)",
  async searchCompanies(query: CompanySearchQuery): Promise<SearchResultPage> {
    return searchOverpass(query);
  },
};

export { osmToCompany, nicheToOsmTag };
