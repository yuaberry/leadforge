/**
 * E2E da IA de recomendação geográfica (leads por área/região/cidade/estado/país)
 * e da tradução automática do produto para outros países.
 *
 * Uso: DATABASE_URL=... bun run scripts/e2e-ia-geo-translate.ts
 */
import "./_server-only-register";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 3 });
const stamp = Date.now();

function check(name: string, ok: boolean, detail?: string): void {
  console.log(`  ${ok ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) throw new Error(`Falhou: ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main(): Promise<void> {
  // 1. Recomendação geográfica de leads
  const { recommendLeads } = await import("@/server/services/lead-recommendation");
  const leads = [
    {
      id: "l1",
      contactName: "Clínica Sorriso SP",
      companyName: "Clínica Sorriso SP",
      companyCategory: "Saúde",
      companyCity: "São Paulo",
      companyState: "SP",
      companyCountry: "Brasil",
      companyWebsite: "clinica-sp.com.br",
      contactEmail: "contato@clinica-sp.com.br",
      contactPhone: "1199999999",
      rating: 4.8,
      userRatingCount: 120,
      leadScore: 60,
    },
    {
      id: "l2",
      contactName: "Academia Rio",
      companyName: "Academia Rio",
      companyCategory: "Fitness",
      companyCity: "Rio de Janeiro",
      companyState: "RJ",
      companyCountry: "Brasil",
      companyWebsite: null,
      contactEmail: null,
      contactPhone: null,
      rating: 3.2,
      userRatingCount: 5,
      leadScore: 40,
    },
    {
      id: "l3",
      contactName: "Dental USA",
      companyName: "Dental USA",
      companyCategory: "Saúde",
      companyCity: "Miami",
      companyState: "FL",
      companyCountry: "Estados Unidos",
      companyWebsite: "dental-usa.com",
      contactEmail: "info@dental-usa.com",
      contactPhone: null,
      rating: 4.9,
      userRatingCount: 200,
      leadScore: 55,
    },
  ];

  const recommended = recommendLeads(leads, {
    city: "São Paulo",
    state: "SP",
    country: "Brasil",
    orgCategories: ["Saúde", "Educação"],
  });

  const first = recommended[0];
  check("lead local (mesma cidade/estado/país) recomendado primeiro", first.id === "l1", `top=${first.id}`);
  check(
    "score do lead local maior que os demais",
    first.recommendationScore > recommended[1].recommendationScore,
    `${first.recommendationScore} > ${recommended[1].recommendationScore}`
  );
  check(
    "lead de outro país pontua menos por diferença geográfica",
    recommended.find((r) => r.id === "l3")!.recommendationScore < first.recommendationScore
  );

  // 2. Tradução automática do produto para os EUA (inglês)
  const { translateProduct } = await import("@/server/services/translate");
  const translated = await translateProduct(
    {
      name: "Guia do Jovem Empreendedor Digital",
      description: "Um guia prático para começar a vender online.",
      targetAudience: "Jovens empreendedores iniciantes",
      sellingArguments: ["Conteúdo prático", "Acesso imediato", "Suporte incluído"],
      category: "Educação",
      niche: "Jovens empreendedores",
    },
    "en"
  );

  check("tradução para os EUA gerada", translated.language === "en", translated.language);
  check("nome do produto preservado na tradução", translated.name.length > 0, translated.name.slice(0, 40));
  check(
    "descrição traduzida/adaptada para o inglês",
    translated.description !== null && translated.description.length > 0
  );
  check(
    "argumentos de venda traduzidos/adaptados",
    translated.sellingArguments.length === 3,
    `${translated.sellingArguments.length} argumentos`
  );

  console.log("\n✅ IA DE RECOMENDAÇÃO GEOGRÁFICA + TRADUÇÃO AUTOMÁTICA VALIDADAS");
  await sql.end();
}

main().catch((e) => {
  console.error("\n✘ Falhou:", e.message);
  process.exit(1);
});
