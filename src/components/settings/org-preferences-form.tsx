"use client";

import { useActionState } from "react";

import { updateOrgPreferencesAction } from "@/app/(app)/settings/organization/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getPlanFees } from "@/lib/pricing";
import type { AccountType } from "@/types/org";

type State = { error?: string; success?: string } | null;

export function OrgPreferencesForm({
  accountType,
  contactEmail,
  contactPhone,
  pixKey,
  pixName,
  pixCity,
  canEdit,
}: {
  accountType: AccountType;
  contactEmail: string | null;
  contactPhone: string | null;
  pixKey: string | null;
  pixName: string | null;
  pixCity: string | null;
  canEdit: boolean;
}) {
  const [state, formAction, pending] = useActionState<State, FormData>(
    updateOrgPreferencesAction,
    null
  );

  return (
    <form action={formAction} className="space-y-5">
      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      {state?.success && (
        <Alert className="border-emerald-500/30 bg-emerald-500/10">
          <AlertDescription className="text-emerald-300">{state.success}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor="accountType">Tipo de conta (define suas taxas)</Label>
        <select
          id="accountType"
          name="accountType"
          defaultValue={accountType}
          disabled={!canEdit}
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="individual">Autônomo (pessoa física)</option>
          <option value="company">Empresa (CNPJ)</option>
        </select>
        <div className="grid gap-2 text-xs sm:grid-cols-2">
          {(["company", "individual"] as const).map((type) => {
            const fees = getPlanFees(type);
            return (
              <div key={type} className="rounded-lg border border-border/60 bg-secondary/30 p-2.5">
                <p className="font-medium">{fees.label}</p>
                <p className="mt-0.5 text-muted-foreground">
                  {fees.conversionFeePercent}% de conversão + R$ {fees.fixedFeePerSale.toFixed(2).replace(".", ",")} por venda
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recebimento direto com Pix */}
      <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
        <div>
          <p className="text-sm font-semibold text-emerald-300">Receba com Pix direto (sem intermediário)</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Configure sua chave Pix e os links rastreados das campanhas passam a abrir uma
            página de pagamento Pix — a venda entra automaticamente no LeadForge.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="pixKey">Chave Pix</Label>
            <Input
              id="pixKey"
              name="pixKey"
              defaultValue={pixKey ?? ""}
              disabled={!canEdit}
              placeholder="CPF/CNPJ, e-mail, telefone ou chave aleatória"
              maxLength={200}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pixName">Nome do beneficiário</Label>
            <Input id="pixName" name="pixName" defaultValue={pixName ?? ""} disabled={!canEdit} placeholder="Seu nome ou o da empresa" maxLength={80} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pixCity">Cidade</Label>
            <Input id="pixCity" name="pixCity" defaultValue={pixCity ?? ""} disabled={!canEdit} placeholder="Sua cidade" maxLength={60} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="contactEmail">E-mail para notificações</Label>
          <Input
            id="contactEmail"
            name="contactEmail"
            type="email"
            defaultValue={contactEmail ?? ""}
            disabled={!canEdit}
            placeholder="Deixe vazio para usar o e-mail do owner"
            maxLength={200}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="contactPhone">WhatsApp para avisos de venda</Label>
          <Input
            id="contactPhone"
            name="contactPhone"
            defaultValue={contactPhone ?? ""}
            disabled={!canEdit}
            placeholder="5511999999999"
            maxLength={20}
          />
          <p className="text-xs text-muted-foreground">
            DDI + DDD + número, somente dígitos. Ex.: 5511999999999.
          </p>
        </div>
      </div>

      {canEdit && (
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Salvar preferências"}
        </Button>
      )}
    </form>
  );
}
