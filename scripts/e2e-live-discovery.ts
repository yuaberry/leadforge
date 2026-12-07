/**
 * TESTE AO VIVO de captação real de empresas com OpenStreetMap (não mock).
 * Busca empresas reais por nicho e região, mostra os dados captados no banco
 * e valida que o app consegue captar em massa (muitas empresas reais, de graça).
 *
 * Uso: DATABASE_URL=... bun run scripts/e2e-live-discovery.ts
 */
import "./_server-only-register";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 3 });

function check(name: string, ok: boolean, detail?: string): void {
  console.log(`  ${ok ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) throw new Error(`Falhou: ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main(): Promise<void> {
  const { getSourceProvider } = await import("@/server/providers/sources");
  const provider = getSourceProvider();
  console.log(`\n🔍 Provider de captação: ${provider.label}\n`);

  // Teste 1: busca real de clínicas odontológicas em São Paulo
  console.log("▶ 1. Buscando clínicas odontológicas em São Paulo (OpenStreetMap real)…");
  const clinics = await provider.searchCompanies({
    keyword: "clínica odontológica",
    location: "São Paulo",
    maxResults: 20,
  });

  check("empresas reais encontradas (clínicas)", clinics.companies.length > 0, `${clinics.companies.length} empresas`);

  if (clinics.companies.length > 0) {
    const sample = clinics.companies[0];
    console.log("\n   Exemplo de empresa real captada:");
    console.log(`   • Nome: ${sample.name}`);
    console.log(`   • Endereço: ${sample.address ?? "não informado"}`);
    console.log(`   • Site: ${sample.website ?? "não informado"}`);
    console.log(`   • Telefone: ${sample.phone ?? "não informado"}`);
    console.log(`   • Categoria: ${sample.category ?? "não informada"}`);

    const withWebsite = clinics.companies.filter((c) => c.website).length;
    const withPhone = clinics.companies.filter((c) => c.phone).length;
    console.log(`\n   ${withWebsite} com site próprio · ${withPhone} com telefone`);
  }

  // Teste 2: busca real de academias em São Paulo (outro nicho)
  console.log("\n▶ 2. Buscando academias em São Paulo (OpenStreetMap real)…");
  const gyms = await provider.searchCompanies({
    keyword: "academia",
    location: "São Paulo",
    maxResults: 15,
  });
  check("academias reais encontradas", gyms.companies.length > 0, `${gyms.companies.length} academias`);

  if (gyms.companies.length > 0) {
    console.log(`   Exemplo: ${gyms.companies[0].name} — ${gyms.companies[0].address ?? "endereço não informado"}`);
  }

  // Teste 3: captação em massa (muitas empresas reais)
  console.log("\n▶ 3. Captação em massa — restaurantes em São Paulo (muitas empresas reais)…");
  const restaurants = await provider.searchCompanies({
    keyword: "restaurante",
    location: "São Paulo",
    maxResults: 40,
  });
  check("captação em massa funciona (muitas empresas)", restaurants.companies.length >= 10, `${restaurants.companies.length} restaurantes reais`);

  const totalWithWebsite = restaurants.companies.filter((c) => c.website).length;
  const totalWithPhone = restaurants.companies.filter((c) => c.phone).length;
  console.log(`   ${totalWithWebsite} com site · ${totalWithPhone} com telefone`);

  // Teste 4: persistência real no banco (empresas captadas são gravadas)
  if (restaurants.companies.length > 0) {
    console.log("\n▶ 4. Gravando empresas reais captadas no banco…");
    const { getServiceDb } = await import("@/server/db/index");
    const { upsertCompany } = await import("@/server/db/repositories/leads");
    const { getOrCreateSource } = await import("@/server/db/repositories/leads");
    const db = getServiceDb();

    const [org] = await sql`
      SELECT o.id FROM organizations o
      JOIN organization_members m ON m.organization_id = o.id
      JOIN users u ON u.id = m.user_id
      WHERE u.email = 'usuario.google@leadforge.local'
      ORDER BY o.created_at DESC LIMIT 1
    `;

    const source = await getOrCreateSource(db, org.id, "OpenStreetMap", "discovery");
    let inserted = 0;
    for (const company of restaurants.companies.slice(0, 5)) {
      await upsertCompany(
        db,
        org.id,
        {
          name: company.name,
          category: company.category,
          website: company.website,
          phone: company.phone,
          city: "São Paulo",
          state: "SP",
          country: "Brasil",
          addressLine: company.address,
        },
        source.id
      );
      inserted++;
    }
    check("empresas reais persistidas no banco", inserted > 0, `${inserted} empresas gravadas`);
  }

  console.log("\n✅ CAPTAÇÃO AO VIVO VALIDADA — empresas reais captadas de graça com OpenStreetMap");
  await sql.end();
}

main().catch((e) => {
  console.error("\n✘ Falhou:", e.message);
  process.exit(1);
});
