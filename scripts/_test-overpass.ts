import { openStreetMapProvider } from "@/server/providers/sources/openstreetmap";
async function main() {
  try {
    const result = await openStreetMapProvider.searchCompanies({
      keyword: "clínica odontológica",
      location: "São Paulo",
      maxResults: 10,
    });
    console.log("Empresas encontradas:", result.companies.length);
    console.log(result.companies.slice(0, 3));
  } catch (e) {
    console.error("Erro:", e.message);
  }
}
main().catch(console.error);
