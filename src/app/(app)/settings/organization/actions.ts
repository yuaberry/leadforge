"use server";

import { revalidatePath } from "next/cache";

import { requireOrgContext } from "@/server/auth/session";
import { withTenantDb } from "@/server/db/tenant";
import { updateOrganizationName, updateOrganizationSettings } from "@/server/db/repositories/organizations";
import { createOrganizationSchema, parseOrgSettings } from "@/validators/org";

type OrgState = { error?: string; success?: string } | null;

export async function updateOrgNameAction(
  _prev: OrgState,
  formData: FormData
): Promise<OrgState> {
  const ctx = await requireOrgContext();

  if (!["owner", "admin"].includes(ctx.membership.role)) {
    return { error: "Apenas owners e admins podem renomear a organização." };
  }

  const parsed = createOrganizationSchema.safeParse({
    name: String(formData.get("name") ?? ""),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Nome inválido." };
  }

  await withTenantDb(ctx.accessToken, (db) =>
    updateOrganizationName(db, ctx.organization.id, parsed.data.name)
  );

  revalidatePath("/settings/organization");
  revalidatePath("/dashboard");
  return { success: "Nome atualizado." };
}

/**
 * Preferências da conta: tipo (CNPJ/autônomo — muda a tabela de taxas) e
 * contato para notificações de vendas/metas (e-mail + WhatsApp).
 * Preserva todas as outras settings (metas, pesos, canais, sonho...).
 */
export async function updateOrgPreferencesAction(
  _prev: OrgState,
  formData: FormData
): Promise<OrgState> {
  const ctx = await requireOrgContext();

  if (!["owner", "admin"].includes(ctx.membership.role)) {
    return { error: "Apenas owners e admins podem alterar as preferências." };
  }

  const accountType = String(formData.get("accountType") ?? "individual");
  if (!["company", "individual"].includes(accountType)) {
    return { error: "Tipo de conta inválido." };
  }

  const contactEmail = String(formData.get("contactEmail") ?? "").trim();
  const contactPhone = String(formData.get("contactPhone") ?? "").trim();

  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return { error: "E-mail de notificações inválido." };
  }
  if (contactPhone && !/^\d{10,15}$/.test(contactPhone)) {
    return { error: "WhatsApp deve ter apenas números com DDI+DDD (ex.: 5511999999999)." };
  }

  await withTenantDb(ctx.accessToken, async (db) => {
    const settings = parseOrgSettings(ctx.organization.settings);
    await updateOrganizationSettings(db, ctx.organization.id, {
      ...settings,
      accountType: accountType as "company" | "individual",
      contact: {
        email: contactEmail || null,
        phone: contactPhone || null,
      },
      pix: {
        key: String(formData.get("pixKey") ?? "").trim() || null,
        name: String(formData.get("pixName") ?? "").trim() || null,
        city: String(formData.get("pixCity") ?? "").trim() || null,
      },
    });
  });

  revalidatePath("/settings/organization");
  revalidatePath("/reports");
  return { success: "Preferências atualizadas." };
}
