import "server-only";

import type { SourceProvider } from "./types";
import { googlePlacesProvider } from "./google-places";
import { openStreetMapProvider } from "./openstreetmap";
import { mockSourceProvider } from "./mock";

/**
 * Factory — escolha da fonte de empresas:
 *   - Testes (VITEST/NODE_ENV=test) → mock determinístico (não depende de APIs externas);
 *   - GOOGLE_PLACES_API_KEY presente → Google Places (oficial, campos completos);
 *   - sem chave → **OpenStreetMap / Overpass (GRATUITO, sem chave)** — dados
 *     abertos reais de empresas, sem custo, sem API paga (com mirrors e retry).
 */
export function getSourceProvider(): SourceProvider {
  if (process.env.VITEST || process.env.NODE_ENV === "test") {
    return mockSourceProvider;
  }
  if (process.env.GOOGLE_PLACES_API_KEY) return googlePlacesProvider;
  return openStreetMapProvider;
}

export function sourceProviderKind(): "google_places" | "openstreetmap" | "mock" {
  if (process.env.VITEST || process.env.NODE_ENV === "test") return "mock";
  if (process.env.GOOGLE_PLACES_API_KEY) return "google_places";
  return "openstreetmap";
}

export { SourceProviderError } from "./types";
export { parsePlacesResponse } from "./places-parser";
export { openStreetMapProvider } from "./openstreetmap";
export { mockSourceProvider } from "./mock";
