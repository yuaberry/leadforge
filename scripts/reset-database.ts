/**
 * LEADFORGE — Limpeza total dos dados fictícios de teste.
 *
 * Apaga TODOS os dados de negócio (organizações, leads, vendas, produtos,
 * notificações, campanhas, usuários) mantendo apenas o SCHEMA do banco
 * (tabelas, enums, policies). O usuário começa do zero e cria a própria conta.
 *
 * ⚠️ IRREVERSÍVEL. Use apenas no ambiente local de testes.
 *
 * Uso: DATABASE_URL=... bun run scripts/reset-database.ts
 */
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 2 });

const TABLES = [
  "notifications",
  "goal_contributions",
  "financial_transactions",
  "sales",
  "link_clicks",
  "link_tokens",
  "messages",
  "conversations",
  "campaign_leads",
  "campaign_steps",
  "campaigns",
  "commerce_integrations",
  "products",
  "lead_scores",
  "lead_analyses",
  "lead_tags",
  "activities",
  "leads",
  "contacts",
  "companies",
  "lead_sources",
  "capture_pages",
  "form_submissions",
  "import_batches",
  "email_accounts",
  "suppression_list",
  "goals",
  "deals",
  "tasks",
  "audit_logs",
  "organization_members",
  "invites",
  "organizations",
  "users",
] as const;

async function main(): Promise<void> {
  console.log("⚠️  Apagando TODOS os dados fictícios de teste (schema preservado)…\n");

  // Cada DELETE é independente — uma tabela inexistente não aborta as demais.
  for (const table of TABLES) {
    try {
      const result = await sql.unsafe(`DELETE FROM public.${table}`);
      console.log(`  ✔ ${table.padEnd(28)} ${result.count} registro(s) removido(s)`);
    } catch {
      console.log(`  · ${table.padEnd(28)} (ausente nesta versão)`);
    }
  }
  // auth.users do mock Supabase (se existir o schema auth)
  try {
    await sql.unsafe(`DELETE FROM auth.users`);
    console.log(`  ✔ ${"auth.users".padEnd(28)} usuários de teste removidos`);
  } catch {
    console.log("  · auth.users (schema ausente)");
  }

  console.log("\n✅ Banco limpo — pronto para criar a sua conta do zero.");
  await sql.end();
}

main().catch((e) => {
  console.error("Falhou:", e.message);
  process.exit(1);
});
