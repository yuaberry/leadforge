"use server";

import { revalidatePath } from "next/cache";

import { requireOrgContext } from "@/server/auth/session";
import { withTenantDb } from "@/server/db/tenant";
import { getOrCreateSource, upsertCompany } from "@/server/db/repositories/leads";
import { createCompanySchema } from "@/validators/company";

type CompanyActionState = { error?: string; success?: string } | null;

/**
 * Cria uma empresa na base da organização, em QUALQUER nicho.
 * O usuário escolhe o nicho livremente — o campo não é um enum fechado.
 * Reaproveita a deduplicação do domínio de leads (upsertCompany), para
 * nunca duplicar a mesma empresa por domínio/telefone/e-mail.
 */
export async function createCompanyAction(
  _prev: CompanyActionState,
  formData: FormData
): Promise<CompanyActionState> {
  const ctx = await requireOrgContext();

  const parsed = createCompanySchema.safeParse({
    name: String(formData.get("name") ?? ""),
    category: String(formData.get("category") ?? ""),
    description: String(formData.get("description") ?? ""),
    website: String(formData.get("website") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? ""),
    city: String(formData.get("city") ?? ""),
    state: String(formData.get("state") ?? ""),
    addressLine: String(formData.get("addressLine") ?? ""),
    country: String(formData.get("country") ?? ""),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  try {
    const result = await withTenantDb(ctx.accessToken, async (db) => {
      const source = await getOrCreateSource(db, ctx.organization.id, "Cadastro manual", "manual");
      const { company, created } = await upsertCompany(
        db,
        ctx.organization.id,
        {
          name: parsed.data.name,
          category: parsed.data.category,
          description: parsed.data.description || null,
          website: parsed.data.website || null,
          phone: parsed.data.phone || null,
          email: parsed.data.email || null,
          city: parsed.data.city || null,
          state: parsed.data.state || null,
          addressLine: parsed.data.addressLine || null,
          country: parsed.data.country || null,
        },
        source.id
      );
      return { company, created };
    });

    if (!result.created) {
      return { success: "Esta empresa já existia na sua base — os dados foram atualizados." };
    }
  } catch (erro) {
    return { error: erro instanceof Error ? erro.message : "Erro ao criar a empresa." };
  }

  revalidatePath("/companies");
  return { success: "Empresa criada com sucesso." };
}
