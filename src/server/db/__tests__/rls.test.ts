/**
 * Testes de Row Level Security — GATE da Phase 1.
 *
 * Pré-requisito: DATABASE_URL configurado e migrations aplicadas:
 *   bun run db:migrate
 *
 * Sem DATABASE_URL, a suíte é pulada (o gate de fase segue verde com os
 * testes unitários; ao configurar o Supabase, esta suíte ativa sozinha).
 *
 * Invariáveis testadas:
 *   1. Tenant A nunca vê dados do tenant B.
 *   2. Escalada de privilégio é bloqueada (invite de owner, insert cross-tenant).
 *   3. Trigger de owner funciona no fluxo real (claims autenticadas).
 *   4. O mecanismo withTenantDb (SET LOCAL ROLE + claims) usado pelo app.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";

const DATABASE_URL = process.env.DATABASE_URL;

const suite = describe.skipIf(!DATABASE_URL);

suite("RLS — isolamento entre tenants", () => {
  type SqlClient = postgres.Sql<Record<string, unknown>>;
  let service: SqlClient;

  const idA = randomUUID();
  const idB = randomUUID();
  const idC = randomUUID();
  // Usuário SEM nenhuma membership — usado para provar o default deny.
  // Não pode ser o idC: o teste de convite adiciona o idC como member da Org A.
  const idD = randomUUID();
  let orgA: string;
  let orgB: string;
  const createdOrgIds: string[] = [];

  async function asUser<T>(
    userId: string,
    claims: { email?: string },
    fn: (tx: postgres.TransactionSql<Record<string, unknown>>) => Promise<T>
  ): Promise<T> {
    const result = await service.begin(async (tx) => {
      const jwt = JSON.stringify({
        sub: userId,
        role: "authenticated",
        ...(claims.email ? { email: claims.email } : {}),
      });
      await tx`SELECT set_config('request.jwt.claims', ${jwt}, true)`;
      await tx`SET LOCAL ROLE authenticated`;
      return (await fn(tx)) as unknown as T;
    });
    return result as T;
  }

  beforeAll(async () => {
    service = postgres(DATABASE_URL as string, { max: 5 });

    // Segredos de runtime usados pela suíte (link de unsubscribe/criptografia).
    // Valores fixos e locais — nunca de produção.
    process.env.LINK_TOKEN_SECRET ||= "test-link-token-secret-0123456789abcdef";
    process.env.APP_ENCRYPTION_KEY ||= "dGVzdC1rZXktMzItYnl0ZXMtZm9yLXRlc3RzLW9ubHk=";

    // Seed direto como owner (bypassa RLS; o trigger de org não cria
    // membership porque auth.uid() é null nesta conexão).
    await service`
      INSERT INTO public.users (id, full_name, email)
      VALUES
        (${idA}, 'User A', 'a@test.local'),
        (${idB}, 'User B', 'b@test.local'),
        (${idC}, 'User C', 'c@test.local'),
        (${idD}, 'User D', 'd@test.local')
    `;

    const [rowA] = await service`
      INSERT INTO public.organizations (name, slug)
      VALUES ('Org A', ${"orga-" + idA.slice(0, 8)})
      RETURNING id
    `;
    const [rowB] = await service`
      INSERT INTO public.organizations (name, slug)
      VALUES ('Org B', ${"orgb-" + idB.slice(0, 8)})
      RETURNING id
    `;
    orgA = rowA.id;
    orgB = rowB.id;
    createdOrgIds.push(orgA, orgB);

    await service`
      INSERT INTO public.organization_members (organization_id, user_id, role)
      VALUES
        (${orgA}, ${idA}, 'owner'),
        (${orgB}, ${idB}, 'owner')
    `;
  });

  afterAll(async () => {
    if (service) {
      for (const orgId of createdOrgIds) {
        await service`DELETE FROM public.organizations WHERE id = ${orgId}`;
      }
      await service`DELETE FROM public.users WHERE id IN (${idA}, ${idB}, ${idC}, ${idD})`;
      await service.end({ timeout: 5 });
    }
  });

  it("tenant A vê apenas a própria organização", async () => {
    const rows = await asUser(idA, {}, (tx) =>
      tx`SELECT id FROM public.organizations`
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(orgA);
  });

  it("tenant A não vê memberships do tenant B", async () => {
    const rows = await asUser(idA, {}, (tx) =>
      tx`SELECT * FROM public.organization_members WHERE organization_id = ${orgB}`
    );
    expect(rows).toHaveLength(0);
  });

  it("tenant A não atualiza organização do tenant B", async () => {
    const result = await asUser(idA, {}, (tx) =>
      tx`UPDATE public.organizations SET name = 'Hackeada' WHERE id = ${orgB}`
    );
    expect(result.count).toBe(0);

    const [org] = await service`SELECT name FROM public.organizations WHERE id = ${orgB}`;
    expect(org.name).toBe("Org B");
  });

  it("tenant A não insere membro em organização do tenant B", async () => {
    await expect(
      asUser(idA, {}, (tx) =>
        tx`INSERT INTO public.organization_members (organization_id, user_id, role)
           VALUES (${orgB}, ${idA}, 'member')`
      )
    ).rejects.toThrow(/row-level security/i);
  });

  it("usuário sem organização não vê nenhuma organização", async () => {
    const rows = await asUser(idC, {}, (tx) =>
      tx`SELECT id FROM public.organizations`
    );
    expect(rows).toHaveLength(0);
  });

  it("perfil de não-membro é invisível (users select policy)", async () => {
    const rows = await asUser(idA, {}, (tx) =>
      tx`SELECT id FROM public.users WHERE id = ${idB}`
    );
    expect(rows).toHaveLength(0);
  });

  it("trigger promove criador a owner na criação da org (fluxo real)", async () => {
    const [orgC] = await asUser(idC, {}, (tx) =>
      tx`INSERT INTO public.organizations (name, slug)
         VALUES ('Org C', ${"orgc-" + idC.slice(0, 8)})
         RETURNING id`
    );
    createdOrgIds.push(orgC.id);

    const members = await asUser(idC, {}, (tx) =>
      tx`SELECT role FROM public.organization_members WHERE organization_id = ${orgC.id}`
    );
    expect(members).toHaveLength(1);
    expect(members[0].role).toBe("owner");
  });

  it("convite com papel owner é bloqueado pela policy (anti-escalada)", async () => {
    await expect(
      asUser(idA, {}, (tx) =>
        tx`INSERT INTO public.invites (organization_id, email, role, token, created_by, expires_at)
           VALUES (${orgA}, NULL, 'owner', ${"tok-" + randomUUID()}, ${idA}, now() + interval '7 days')`
      )
    ).rejects.toThrow(/row-level security/i);
  });

  it("fluxo de convite: aceite válido funciona, e-mail errado é bloqueado", async () => {
    const token = "tok-" + randomUUID();

    // A (owner da Org A) cria convite para c@test.local
    await asUser(idA, {}, (tx) =>
      tx`INSERT INTO public.invites (organization_id, email, role, token, created_by, expires_at)
         VALUES (${orgA}, 'c@test.local', 'member', ${token}, ${idA}, now() + interval '7 days')`
    );

    // B (e-mail diferente) tenta aceitar — bloqueado
    await expect(
      asUser(idB, { email: "b@test.local" }, (tx) =>
        tx`INSERT INTO public.organization_members (organization_id, user_id, role)
           VALUES (${orgA}, ${idB}, 'member')`
      )
    ).rejects.toThrow(/row-level security/i);

    // C (e-mail certo) aceita com sucesso
    await asUser(idC, { email: "c@test.local" }, async (tx) => {
      await tx`INSERT INTO public.organization_members (organization_id, user_id, role)
                VALUES (${orgA}, ${idC}, 'member')`;
      const res = await tx`UPDATE public.invites
                SET status = 'accepted', accepted_by = ${idC}, accepted_at = now()
                WHERE token = ${token}`;
      expect(res.count).toBe(1);
    });

    // C agora vê a Org A
    const rows = await asUser(idC, { email: "c@test.local" }, (tx) =>
      tx`SELECT id FROM public.organizations`
    );
    expect(rows.map((r) => String(r.id))).toContain(orgA);
  });

  it("withTenantDb (mecanismo de produção) roda sob RLS com claims", async () => {
    const { withTenantDb } = await import("@/server/db/tenant");
    const { organizations } = await import("@/server/db/schema");

    const rows = await withTenantDb(
      JSON.stringify({ sub: idA, role: "authenticated" }),
      async (db) => {
        const result = await db.select().from(organizations);
        return result;
      }
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(orgA);
  });

  it("withTenantDb aceita um ACCESS TOKEN JWT real (claims decodificadas do payload)", async () => {
    const { withTenantDb } = await import("@/server/db/tenant");
    const { organizations } = await import("@/server/db/schema");

    // JWT no formato do Supabase: header.payload.signature (payload em base64url).
    // É exatamente o que `session.access_token` entrega em produção.
    const payload = Buffer.from(
      JSON.stringify({ sub: idA, role: "authenticated", email: "a@test.local" })
    ).toString("base64url");
    const accessToken = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${payload}.assinatura-fake`;

    const rows = await withTenantDb(accessToken, async (db) => {
      return await db.select().from(organizations);
    });

    // Se as claims não fossem decodificadas, auth.uid() retornaria NULL
    // (RLS negaria tudo) ou o cast ::jsonb do Supabase quebraria a query.
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(orgA);
  });

  it("Phase 2: leads e companies de outra org são invisíveis e imutáveis", async () => {
    const [companyA] = await service`
      INSERT INTO public.companies (organization_id, name) VALUES (${orgA}, 'Empresa A') RETURNING id
    `;
    const [leadA] = await service`
      INSERT INTO public.leads (organization_id, company_id, stage)
      VALUES (${orgA}, ${companyA.id}, 'new') RETURNING id
    `;
    const [companyB] = await service`
      INSERT INTO public.companies (organization_id, name) VALUES (${orgB}, 'Empresa B') RETURNING id
    `;
    const [leadB] = await service`
      INSERT INTO public.leads (organization_id, company_id, stage)
      VALUES (${orgB}, ${companyB.id}, 'new') RETURNING id
    `;

    // A vê apenas o lead da própria org
    const rowsA = await asUser(idA, {}, (tx) => tx`SELECT id FROM public.leads`);
    const idsA = rowsA.map((r) => String(r.id));
    expect(idsA).toContain(leadA.id);
    expect(idsA).not.toContain(leadB.id);

    // A vê apenas a company da própria org
    const companiesA = await asUser(idA, {}, (tx) => tx`SELECT id FROM public.companies`);
    const companyIdsA = companiesA.map((r) => String(r.id));
    expect(companyIdsA).toContain(companyA.id);
    expect(companyIdsA).not.toContain(companyB.id);

    // A não atualiza o lead do tenant B
    const updateRes = await asUser(idA, {}, (tx) =>
      tx`UPDATE public.leads SET stage = 'won' WHERE id = ${leadB.id}`
    );
    expect(updateRes.count).toBe(0);

    // A não insere lead na org B (policy de insert)
    await expect(
      asUser(idA, {}, (tx) =>
        tx`INSERT INTO public.leads (organization_id, stage) VALUES (${orgB}, 'new')`
      )
    ).rejects.toThrow(/row-level security/i);

    // Sem membership alguma, D não vê nenhum lead (default deny)
    const rowsD = await asUser(idD, {}, (tx) => tx`SELECT id FROM public.leads`);
    expect(rowsD).toHaveLength(0);
  });

  it("Phase 2: dedup de leads é garantido por índice único (company × contact)", async () => {
    const [contact] = await service`
      INSERT INTO public.contacts (organization_id, full_name, email, email_normalized)
      VALUES (${orgA}, 'Duplicado Silva', 'dup@test.local', 'dup@test.local') RETURNING id
    `;

    // primeira inserção ok
    await asUser(idA, {}, (tx) =>
      tx`INSERT INTO public.leads (organization_id, company_id, contact_id)
         VALUES (${orgA}, NULL, ${contact.id})`
    );

    // segunda inserção com o mesmo par conflita (índice único parcial)
    await expect(
      asUser(idA, {}, (tx) =>
        tx`INSERT INTO public.leads (organization_id, company_id, contact_id)
           VALUES (${orgA}, NULL, ${contact.id})`
      )
    ).rejects.toThrow(/duplicate key|unique/i);

    await service`DELETE FROM public.contacts WHERE id = ${contact.id}`;
  });

  it("Phase 3: webhook simulado cria sale idempotente com atribuição (gate)", async () => {
    const { ingestSaleEvent } = await import("@/server/services/commerce-ingest");

    const [product] = await service`
      INSERT INTO public.products (organization_id, name, type, platform, checkout_url)
      VALUES (${orgA}, 'Produto Gate', 'own', 'kiwify', 'https://pay.kiwify.com.br/gate')
      RETURNING id
    `;
    const [token] = await service`
      INSERT INTO public.link_tokens (organization_id, product_id, label, token)
      VALUES (${orgA}, ${product.id}, 'teste', 'gatetoken0001')
      RETURNING id
    `;

    const event = {
      externalOrderId: "ord_gate_1",
      status: "paid" as const,
      amount: 297,
      commissionAmount: 148.5,
      currency: "BRL",
      customerName: "Cliente Teste",
      customerEmail: "cliente@test.local",
      externalProductId: null,
      utm: { source: "instagram", campaign: "lf_gatetoken0001", content: "direct", term: null },
      occurredAt: new Date().toISOString(),
    };

    const input = {
      organizationId: orgA,
      integrationId: null,
      platform: "kiwify",
      rawPayload: { event: "order.paid" },
    };

    const first = await ingestSaleEvent({ ...input, event });
    expect(first.created).toBe(true);
    expect(first.attributed).toBe(true);

    // idempotência: mesmo pedido não duplica
    const second = await ingestSaleEvent({ ...input, event });
    expect(second.created).toBe(false);
    expect(second.saleId).toBe(first.saleId);

    const salesRows = await service`SELECT * FROM public.sales WHERE organization_id = ${orgA}`;
    expect(salesRows).toHaveLength(1);
    expect(String(salesRows[0].link_token_id)).toBe(token.id);
    expect(String(salesRows[0].product_id)).toBe(product.id);
    expect(salesRows[0].status).toBe("paid");

    // reembolso atualiza o status
    await ingestSaleEvent({
      ...input,
      event: { ...event, status: "refunded" },
    });
    const [updated] = await service`SELECT status FROM public.sales WHERE id = ${first.saleId}`;
    expect(updated.status).toBe("refunded");
  });

  it("Phase 5 (gate): venda paga alimenta lucro e sobe a meta automaticamente", async () => {
    const { ingestSaleEvent } = await import("@/server/services/commerce-ingest");

    // seed: meta + settings com alocação 50%
    const [goal] = await service`
      INSERT INTO public.goals (organization_id, name, target_amount)
      VALUES (${orgA}, 'Notebook dos sonhos', 500)
      RETURNING id
    `;
    await service`
      UPDATE public.organizations
      SET settings = jsonb_build_object('goalSettings', jsonb_build_object('autoAllocatePercent', 50, 'targetGoalId', ${goal.id}::text))
      WHERE id = ${orgA}
    `;

    const event = {
      externalOrderId: "ord_goal_1",
      status: "paid" as const,
      amount: 1000,
      commissionAmount: 400,
      currency: "BRL",
      customerName: "Cliente Meta",
      customerEmail: "meta@test.local",
      externalProductId: null,
      utm: { source: null, campaign: null, content: null, term: null },
      occurredAt: new Date().toISOString(),
    };

    const result = await ingestSaleEvent({
      organizationId: orgA,
      integrationId: null,
      platform: "kiwify",
      event,
      rawPayload: {},
    });
    expect(result.created).toBe(true);

    // 1. receita registrada no financeiro (comissão R$ 400)
    const finance = await service`
      SELECT type, amount FROM public.financial_transactions
      WHERE organization_id = ${orgA} AND sale_id = ${result.saleId}
    `;
    expect(finance).toHaveLength(1);
    expect(finance[0].type).toBe("revenue");
    expect(Number(finance[0].amount)).toBe(400);

    // 2. meta recebeu 50% da comissão (R$ 200) — e marcou atingida (alvo 500? não, 200 < 500)
    const contributions = await service`
      SELECT amount, source FROM public.goal_contributions WHERE goal_id = ${goal.id}
    `;
    expect(contributions).toHaveLength(1);
    expect(Number(contributions[0].amount)).toBe(200);
    expect(contributions[0].source).toBe("auto_sale");

    // 3. idempotência: reentrega da venda NÃO duplica contribuição
    await ingestSaleEvent({
      organizationId: orgA,
      integrationId: null,
      platform: "kiwify",
      event,
      rawPayload: {},
    });
    const contributionsAfter = await service`
      SELECT amount FROM public.goal_contributions WHERE goal_id = ${goal.id}
    `;
    expect(contributionsAfter).toHaveLength(1);

    // 4. meta atingida quando completa → status reached + celebração
    await service`
      INSERT INTO public.goal_contributions (organization_id, goal_id, amount, source)
      VALUES (${orgA}, ${goal.id}, 350, 'manual')
    `;
    const { markGoalReachedIfDue } = await import("@/server/db/repositories/crm");
    const { getServiceDb } = await import("@/server/db/index");
    const db = getServiceDb();
    await markGoalReachedIfDue(db, orgA, goal.id);
    const [reached] = await service`SELECT status FROM public.goals WHERE id = ${goal.id}`;
    expect(reached.status).toBe("reached");
  });

  it("Phase 5: contadores das listagens refletem o banco (metas, campanhas, produtos)", async () => {
    // Regressão: as listagens usavam subquery SQL cru onde a coluna saía
    // sem o nome da tabela ("id" resolvia para a tabela interna) — a meta
    // mostrava R$ 0 contribuído, a campanha 0 leads/0 mensagens e o produto
    // 0 vendas, mesmo com os dados no banco.
    const { listGoals } = await import("@/server/db/repositories/crm");
    const { listCampaigns } = await import("@/server/db/repositories/campaigns");
    const { listProducts } = await import("@/server/db/repositories/commerce");
    const { getServiceDb } = await import("@/server/db/index");
    const db = getServiceDb();

    // --- meta com contribuição ---
    const [goal] = await service`
      INSERT INTO public.goals (organization_id, name, target_amount)
      VALUES (${orgA}, 'Meta dos Contadores', 1000) RETURNING id
    `;
    await service`
      INSERT INTO public.goal_contributions (organization_id, goal_id, amount, source)
      VALUES (${orgA}, ${goal.id}, 250, 'manual')
    `;

    const goalsList = await listGoals(db, orgA);
    const listedGoal = goalsList.find((row) => row.goal.id === goal.id);
    expect(listedGoal).toBeDefined();
    expect(Number(listedGoal?.contributed)).toBe(250);

    // --- campanha com leads e mensagens enviadas ---
    const [campaign] = await service`
      INSERT INTO public.campaigns (organization_id, name, mode, status)
      VALUES (${orgA}, 'Campanha Contadores', 'automated', 'active') RETURNING id
    `;
    const [contact] = await service`
      INSERT INTO public.contacts (organization_id, full_name, email, email_normalized)
      VALUES (${orgA}, 'Contador Silva', 'contador@test.local', 'contador@test.local')
      RETURNING id
    `;
    const [lead] = await service`
      INSERT INTO public.leads (organization_id, contact_id) VALUES (${orgA}, ${contact.id})
      RETURNING id
    `;
    await service`
      INSERT INTO public.campaign_leads (organization_id, campaign_id, lead_id, status)
      VALUES (${orgA}, ${campaign.id}, ${lead.id}, 'active')
    `;
    await service`
      INSERT INTO public.messages (organization_id, lead_id, campaign_id, channel, direction, to_address, body, status, sent_at)
      VALUES (${orgA}, ${lead.id}, ${campaign.id}, 'email', 'outbound', 'contador@test.local', 'Oi', 'sent', now())
    `;

    const campaignsList = await listCampaigns(db, orgA);
    const listedCampaign = campaignsList.find((row) => row.campaign.id === campaign.id);
    expect(listedCampaign).toBeDefined();
    expect(listedCampaign?.leadsCount).toBe(1);
    expect(listedCampaign?.messagesSent).toBe(1);

    // --- produto com venda paga ---
    const [product] = await service`
      INSERT INTO public.products (organization_id, name, type, platform, checkout_url)
      VALUES (${orgA}, 'Produto Contador', 'affiliate', 'kiwify', 'https://exemplo.test/ct') RETURNING id
    `;
    await service`
      INSERT INTO public.sales (organization_id, product_id, platform, external_order_id, status, amount)
      VALUES (${orgA}, ${product.id}, 'kiwify', 'ord_contadores_1', 'paid', 197)
    `;

    const productsList = await listProducts(db, orgA);
    const listedProduct = productsList.find((row) => row.product.id === product.id);
    expect(listedProduct).toBeDefined();
    expect(listedProduct?.salesCount).toBe(1);
  });

  it("Phase 6 (gate): contato suprimido NUNCA recebe; opt-out exclui de campanhas futuras", async () => {
    const { decideEligibility } = await import("@/server/services/eligibility");
    const { addSuppression, suppressionRowsForContact, markLeadsOptedOutByEmail } = await import(
      "@/server/db/repositories/campaigns"
    );
    const { processCampaignBatch } = await import("@/server/services/campaign-runner");
    const { getServiceDb } = await import("@/server/db/index");
    const db = getServiceDb();

    // seed: lead elegível + lead suprimido + campanha ativa automatizada com 1 step
    const [contactOk] = await service`
      INSERT INTO public.contacts (organization_id, full_name, email, email_normalized)
      VALUES (${orgA}, 'Elegível Silva', 'elegivel@test.local', 'elegivel@test.local')
      RETURNING id
    `;
    const [contactSup] = await service`
      INSERT INTO public.contacts (organization_id, full_name, email, email_normalized)
      VALUES (${orgA}, 'Suprimido Souza', 'suprimido@test.local', 'suprimido@test.local')
      RETURNING id
    `;
    const [leadOk] = await service`
      INSERT INTO public.leads (organization_id, contact_id, legal_basis, consent_status)
      VALUES (${orgA}, ${contactOk.id}, 'legitimate_interest', 'unknown') RETURNING id
    `;
    const [leadSup] = await service`
      INSERT INTO public.leads (organization_id, contact_id, legal_basis, consent_status)
      VALUES (${orgA}, ${contactSup.id}, 'legitimate_interest', 'unknown') RETURNING id
    `;

    // suppression do segundo contato (motivo bounce)
    await addSuppression(db, {
      organizationId: orgA,
      emailNormalized: "suprimido@test.local",
      channel: "all",
      reason: "bounce",
    });

    const [campaign] = await service`
      INSERT INTO public.campaigns (organization_id, name, mode, status, daily_cap, active_hour_start, active_hour_end)
      VALUES (${orgA}, 'Campanha Gate', 'automated', 'active', 50, 0, 24) RETURNING id
    `;
    await service`
      INSERT INTO public.campaign_steps (organization_id, campaign_id, position, wait_days, subject, body)
      VALUES (${orgA}, ${campaign.id}, 1, 0, 'Olá {{nome}}', 'Mensagem de teste para {{nome}}.')
    `;
    for (const leadId of [leadOk.id, leadSup.id]) {
      await service`
        INSERT INTO public.campaign_leads (organization_id, campaign_id, lead_id, status, current_step, next_step_at)
        VALUES (${orgA}, ${campaign.id}, ${leadId}, 'active', 1, now())
      `;
    }
    // email account para o from address
    await service`
      INSERT INTO public.email_accounts (organization_id, from_email, from_name, webhook_token)
      VALUES (${orgA}, 'teste@leadforge.dev', 'Teste', 'gatetoken0000000001')
    `;

    // processa a campanha (mock provider — sem RESEND_API_KEY)
    const report = await processCampaignBatch(
      db,
      { organizationId: orgA, origin: "http://localhost:3000", fromAddress: "Teste <teste@leadforge.dev>" },
      campaign.id,
      10
    );

    // o lead OK foi enviado; o suprimido foi EXCLUÍDO sem mensagem
    expect(report.processed).toBe(2);
    expect(report.sent).toBe(1);
    expect(report.excluded).toBe(1);

    const [supEntry] = await service`
      SELECT status, excluded_reason FROM public.campaign_leads
      WHERE campaign_id = ${campaign.id} AND lead_id = ${leadSup.id}
    `;
    expect(supEntry.status).toBe("excluded");
    expect(supEntry.excluded_reason).toBe("suppressed");

    const messagesSup = await service`
      SELECT count(*)::int AS total FROM public.messages
      WHERE campaign_id = ${campaign.id} AND lead_id = ${leadSup.id}
    `;
    expect(messagesSup[0].total).toBe(0);

    // opt-out por e-mail marca TODOS os leads com aquele endereço
    const affected = await markLeadsOptedOutByEmail(db, orgA, "elegivel@test.local");
    expect(affected).toBe(1);

    // e o gate agora bloqueia o lead optado-out
    const rows = await suppressionRowsForContact(db, orgA, "elegivel@test.local", null);
    const decision = decideEligibility({
      email: "elegivel@test.local",
      phone: null,
      suppression: rows,
      optedOutAt: new Date().toISOString(),
      consentStatus: "unknown",
      legalBasis: "legitimate_interest",
      channel: "email",
    });
    if (decision.eligible) {
      throw new Error("Contato optado-out deveria estar bloqueado");
    }
    expect(decision.reason).toBe("opted_out");
  });

  it("Phase 7 (gate): webhook WhatsApp simulado cria conversa, entrega status e opt-out suprime", async () => {
    const { parseWhatsAppWebhook } = await import("@/server/services/whatsapp-webhook");
    const { handleWhatsAppWebhook } = await import("@/server/services/whatsapp-inbound");
    const { getServiceDb } = await import("@/server/db/index");
    const { getWhatsAppProvider } = await import("@/server/providers/whatsapp");
    const db = getServiceDb();

    // provider precisa estar em modo mock (sem credenciais da Meta no CI/dev)
    expect(getWhatsAppProvider().kind).toBe("mock");

    // 1. Mensagem recebida de um contato novo
    const inbound = parseWhatsAppWebhook({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "PNID_TEST" },
                contacts: [{ wa_id: "5511900000001", profile: { name: "Zap Cliente" } }],
                messages: [
                  {
                    id: "wamid.in.1",
                    from: "5511900000001",
                    timestamp: 1760000000,
                    type: "text",
                    text: { body: "Oi! Quero saber mais sobre o site." },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    expect(inbound.messages).toHaveLength(1);

    const report1 = await handleWhatsAppWebhook(db, orgA, inbound);
    expect(report1.inboundMessages).toBe(1);
    expect(report1.newLeads).toBe(1);
    expect(report1.optOuts).toBe(0);

    // conversa + mensagem inbound registradas
    const convs = await service`
      SELECT * FROM public.conversations
      WHERE organization_id = ${orgA} AND channel = 'whatsapp'
    `;
    expect(convs).toHaveLength(1);
    expect(convs[0].channel).toBe("whatsapp");
    expect(Number(convs[0].unread_count)).toBe(1);

    // 2. Opt-out por palavra-chave (SAIR)
    const optout = parseWhatsAppWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "PNID_TEST" },
                messages: [
                  {
                    id: "wamid.in.2",
                    from: "5511900000001",
                    timestamp: 1760000100,
                    type: "text",
                    text: { body: "SAIR" },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const report2 = await handleWhatsAppWebhook(db, orgA, optout);
    expect(report2.optOuts).toBe(1);

    // suppression por telefone criada + lead marcado opted_out
    const sup = await service`
      SELECT * FROM public.suppression_list
      WHERE organization_id = ${orgA} AND phone_normalized = '5511900000001'
    `;
    expect(sup).toHaveLength(1);
    expect(sup[0].reason).toBe("optout_keyword");

    const [optedLead] = await service`
      SELECT l.opted_out_at FROM public.leads l
      JOIN public.contacts c ON c.id = l.contact_id
      WHERE l.organization_id = ${orgA} AND c.phone_normalized = '5511900000001'
    `;
    expect(optedLead.opted_out_at).not.toBeNull();

    // 3. Idempotência: reentrega da mesma mensagem não duplica
    const report3 = await handleWhatsAppWebhook(db, orgA, inbound);
    expect(report3.inboundMessages).toBe(0);

    // 4. Status update (mensagem outbound entregue e lida)
    //    (envia uma resposta manual para ter uma mensagem outbound com provider id)
    const msgsBefore = await service`
      SELECT count(*)::int AS total FROM public.conversation_messages WHERE organization_id = ${orgA}
    `;
    expect(msgsBefore[0].total).toBeGreaterThanOrEqual(2); // inbound + confirmação de opt-out

    const statusUpdate = parseWhatsAppWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                statuses: [{ id: "wamid_mock_status_1", status: "delivered" }],
              },
            },
          ],
        },
      ],
    });
    const report4 = await handleWhatsAppWebhook(db, orgA, statusUpdate);
    expect(report4.statusUpdates).toBe(1);
  });

  it("Phase 8 (gate): discovery cria empresas + leads pontuados e re-busca não duplica", async () => {
    const { runDiscovery } = await import("@/server/services/discovery");
    const { getServiceDb } = await import("@/server/db/index");
    const db = getServiceDb();

    const settings = {
      orgCategories: ["Saúde"],
      scoreWeights: {
        no_website: 25,
        old_website: 10,
        social_active: 10,
        established: 15,
        many_reviews: 10,
        contact_available: 5,
        segment_match: 10,
        ai_need: 15,
      },
    };

    // 1. Primeira busca — mock determinístico (sem GOOGLE_PLACES_API_KEY)
    const report1 = await runDiscovery(db, {
      organizationId: orgA,
      query: { keyword: "clínica odontológica", location: "São Paulo", maxResults: 20 },
      ...settings,
    });

    expect(report1.provider).toBe("mock");
    expect(report1.found).toBe(20);
    expect(report1.companiesCreated).toBe(20);
    expect(report1.leadsCreated).toBe(20);
    expect(report1.opportunitiesWithoutWebsite).toBeGreaterThan(0);

    // leads com score (denormalizado) e com base legal de legítimo interesse
    const leadsRows = (await service`
      SELECT l.score, l.legal_basis FROM public.leads l
      JOIN public.companies c ON c.id = l.company_id
      WHERE l.organization_id = ${orgA} AND c.external_id IS NOT NULL
    `) as unknown as Array<{ score: number | null; legal_basis: string | null }>;
    expect(leadsRows).toHaveLength(20);
    expect(leadsRows.every((row) => row.legal_basis === "legitimate_interest")).toBe(true);
    expect(leadsRows.some((row) => row.score !== null)).toBe(true);

    // empresas com external_id (place_id) para refresh futuro
    const companiesRows = await service`
      SELECT count(*)::int AS total FROM public.companies
      WHERE organization_id = ${orgA} AND external_id IS NOT NULL
    `;
    expect(companiesRows[0].total).toBe(20);

    // 2. Re-busca da MESMA query — dedup total: 0 novos
    const report2 = await runDiscovery(db, {
      organizationId: orgA,
      query: { keyword: "clínica odontológica", location: "São Paulo", maxResults: 20 },
      ...settings,
    });
    expect(report2.companiesCreated).toBe(0);
    expect(report2.companiesUpdated).toBe(20);
    expect(report2.leadsCreated).toBe(0);
    expect(report2.leadsExisting).toBe(20);

    const totalLeads = await service`
      SELECT count(*)::int AS total FROM public.leads l
      JOIN public.companies c ON c.id = l.company_id
      WHERE l.organization_id = ${orgA} AND c.external_id IS NOT NULL
    `;
    expect(totalLeads[0].total).toBe(20);
  }, 60_000);
});
