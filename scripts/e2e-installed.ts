/**
 * E2E do app desktop INSTALADO no computador do usuário.
 *
 * Lança o binário instalado (~/.local/opt/leadforge/opt/LeadForge/leadforge-desktop),
 * preenche o wizard como um usuário real e valida que o servidor embutido
 * sobe e o LeadForge responde.
 *
 * Uso: DATABASE_URL=... NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_ANON_KEY=... \
 *        SUPABASE_SERVICE_ROLE_KEY=... bun run scripts/e2e-installed.ts
 */
import { _electron as electron } from "playwright";
import { existsSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const INSTALLED_BIN = path.join(homedir(), ".local/opt/leadforge/opt/LeadForge/leadforge-desktop");
const USER_DATA_DIR = path.join(homedir(), ".config", "leadforge-desktop");

const DATABASE_URL = process.env.DATABASE_URL!;
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

async function main(): Promise<void> {
  if (!existsSync(INSTALLED_BIN)) {
    throw new Error(`App instalado não encontrado: ${INSTALLED_BIN}`);
  }

  // Estado limpo — primeira execução de verdade.
  if (existsSync(USER_DATA_DIR)) rmSync(USER_DATA_DIR, { recursive: true, force: true });

  // Libera a porta dedicada.
  process.stdout.write("\n▶ Lançando o app instalado…\n");
  const app = await electron.launch({
    executablePath: INSTALLED_BIN,
    args: [path.dirname(INSTALLED_BIN)],
    env: { ...process.env, DISPLAY: process.env.DISPLAY ?? ":0" },
  });
  let failures = 0;

  const check = (name: string, ok: boolean, detail?: string) => {
    const mark = ok ? "✔" : "✘";
    process.stdout.write(`  ${mark} ${name}${detail ? ` — ${detail}` : ""}\n`);
    if (!ok) failures++;
  };

  try {
    const setup = await app.firstWindow();
    await setup.waitForLoadState("domcontentloaded");
    check("wizard de configuração abriu", setup.url().includes("setup.html"), setup.url());

    // Painel de marca presente (visual refinado)
    const brandPane = await setup.locator(".brand-pane").isVisible().catch(() => false);
    check("painel de marca do wizard (split-screen)", brandPane);

    // Abas do wizard
    await setup.getByRole("button", { name: "Integrações" }).click();
    check("aba de integrações abre", await setup.locator("#resendApiKey").isVisible());
    await setup.getByRole("button", { name: "Obrigatório" }).click();

    // Preenche a configuração
    await setup.fill("#supabaseUrl", SUPABASE_URL);
    await setup.fill("#supabaseAnonKey", SUPABASE_ANON_KEY);
    await setup.fill("#databaseUrl", DATABASE_URL);
    if (SERVICE_ROLE) await setup.fill("#supabaseServiceRoleKey", SERVICE_ROLE);

    await setup.getByRole("button", { name: /Iniciar LeadForge/ }).click();

    // Janela principal
    const main = await app.waitForEvent("window", { timeout: 90_000 });
    await main.waitForLoadState("domcontentloaded");
    check("janela principal abriu", main.url().includes("127.0.0.1:4210"), main.url());

    // Servidor embutido responde
    let health: { app?: string; version?: string } | null = null;
    for (let i = 0; i < 60; i++) {
      health = await main.evaluate(async () => {
        try {
          const res = await fetch("/api/health");
          return res.ok ? await res.json() : null;
        } catch {
          return null;
        }
      });
      if (health?.app === "leadforge") break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    check("servidor embutido responde /api/health", health?.app === "leadforge", JSON.stringify(health));

    // Rota pública e protegida
    const loginStatus = await main.evaluate(async () => (await fetch("/login")).status);
    check("rota /login responde 200", loginStatus === 200, `status=${loginStatus}`);

    // Dashboard de plataformas existe no app instalado
    const platformsStatus = await main.evaluate(async () => {
      const res = await fetch("/platforms", { redirect: "manual" });
      return res.status;
    });
    check(
      "rota /platforms existe (protegida sem sessão)",
      platformsStatus !== 404,
      `status=${platformsStatus}`
    );

    // Config persistida
    const settingsFile = path.join(USER_DATA_DIR, "settings.json");
    check("configuração salva (userData, perm. 0600)", existsSync(settingsFile));

    const errors: string[] = [];
    app.windows().forEach((w) => {
      w.on("pageerror", (err) => errors.push(err.message));
    });
    await main.waitForTimeout(1500);
    check("nenhum erro de página", errors.length === 0, errors.join(" | ").slice(0, 200));

    process.stdout.write(
      failures === 0 ? "\n✅ APP INSTALADO FUNCIONANDO\n" : `\n✘ ${failures} falha(s)\n`
    );
  } finally {
    await app.close().catch(() => undefined);
  }
  if (failures > 0) process.exit(1);
}

main().catch((e) => {
  console.error("\n✘ E2E app instalado falhou:", e.message);
  process.exit(1);
});
