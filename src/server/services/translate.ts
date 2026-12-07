import "server-only";

import { getAIProvider } from "@/server/providers/ai";

/**
 * LEADFORGE — Tradução automática da oferta para outros países.
 *
 * Quando o usuário vende para outro país (ex.: EUA), a IA traduz a oferta
 * (nome, descrição, argumentos de venda, e-mails de campanha) para o idioma
 * de destino, mantendo tom comercial e contexto do produto.
 *
 * Com OPENROUTER_API_KEY a tradução é real (LLM). Sem chave, o modo mock
 * devolve uma tradução determinística básica (inglês/espanhol) para o fluxo
 * continuar testável — marcada como "modo demonstração".
 */

export type { TargetLanguage } from "@/lib/translate-types";
export { LANGUAGE_LABELS } from "@/lib/translate-types";
import { LANGUAGE_LABELS, type TargetLanguage } from "@/lib/translate-types";

export type ProductTranslationInput = {
  name: string;
  description: string | null;
  targetAudience: string | null;
  sellingArguments: string[];
  category: string | null;
  niche: string | null;
};

export type ProductTranslationResult = {
  language: TargetLanguage;
  name: string;
  description: string | null;
  targetAudience: string | null;
  sellingArguments: string[];
  mode: "ai" | "mock";
};

/** Tradução determinística básica (mock) — mantém o fluxo testável sem chave. */
function mockTranslate(input: ProductTranslationInput, language: TargetLanguage): ProductTranslationResult {
  if (language === "en") {
    return {
      language,
      name: input.name,
      description: input.description
        ? `${input.description} (translated to English by AI in production)`
        : "Digital product to help you sell online. (demo translation)",
      targetAudience: input.targetAudience ?? "People who want to sell online",
      sellingArguments: input.sellingArguments.map((arg) => `${arg} (EN)`),
      mode: "mock",
    };
  }
  if (language === "es") {
    return {
      language,
      name: input.name,
      description: input.description
        ? `${input.description} (traducido al español por IA en producción)`
        : "Producto digital para ayudarte a vender en línea. (traducción demo)",
      targetAudience: input.targetAudience ?? "Personas que quieren vender en línea",
      sellingArguments: input.sellingArguments.map((arg) => `${arg} (ES)`),
      mode: "mock",
    };
  }
  return {
    language,
    name: input.name,
    description: input.description,
    targetAudience: input.targetAudience,
    sellingArguments: input.sellingArguments,
    mode: "mock",
  };
}

/** Traduz a oferta do produto para o idioma de destino (IA real ou mock). */
export async function translateProduct(
  input: ProductTranslationInput,
  language: TargetLanguage
): Promise<ProductTranslationResult> {
  const provider = getAIProvider();

  if (provider.kind === "mock") {
    return mockTranslate(input, language);
  }

  const systemPrompt =
    "Você é um tradutor profissional de marketing digital. Traduza o conteúdo " +
    "do produto para o idioma de destino mantendo o tom comercial persuasivo, " +
    "o contexto do nicho e a clareza da oferta. Responda APENAS em JSON válido " +
    "com as chaves: name, description, targetAudience, sellingArguments (array de strings).";

  const userPrompt =
    `Idioma de destino: ${language} (${LANGUAGE_LABELS[language]}).\n\n` +
    `Nome do produto: ${input.name}\n` +
    `Descrição: ${input.description ?? "(sem descrição)"}\n` +
    `Público-alvo: ${input.targetAudience ?? "(não informado)"}\n` +
    `Categoria: ${input.category ?? "(não informada)"}\n` +
    `Nicho: ${input.niche ?? "(não informado)"}\n` +
    `Argumentos de venda:\n${input.sellingArguments.map((a) => `- ${a}`).join("\n")}`;

  const raw = await provider.generateText({
    systemPrompt,
    userPrompt,
    temperature: 0.3,
    maxTokens: 2000,
  });

  // O provider devolve texto (JSON) — fazemos o parse tolerante.
  let parsed: Partial<ProductTranslationResult> = {};
  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) parsed = JSON.parse(jsonMatch[0]);
  } catch {
    parsed = {};
  }

  return {
    language,
    name: parsed.name ?? input.name,
    description: parsed.description ?? input.description,
    targetAudience: parsed.targetAudience ?? input.targetAudience,
    sellingArguments: parsed.sellingArguments ?? input.sellingArguments,
    mode: "ai",
  };
}
