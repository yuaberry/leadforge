/**
 * Tipos e constantes compartilhados de tradução (usados por cliente e servidor).
 * Separados do módulo server-only `src/server/services/translate.ts` para que
 * componentes client possam importar sem quebrar o build.
 */

export type TargetLanguage = "en" | "es" | "pt-BR" | "pt-PT" | "fr" | "de" | "it";

export const LANGUAGE_LABELS: Record<TargetLanguage, string> = {
  en: "Inglês (EUA/UK)",
  es: "Espanhol",
  "pt-BR": "Português (Brasil)",
  "pt-PT": "Português (Portugal)",
  fr: "Francês",
  de: "Alemão",
  it: "Italiano",
};
