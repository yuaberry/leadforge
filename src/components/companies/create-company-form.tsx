"use client";

import { useActionState } from "react";
import { Building2 } from "lucide-react";

import { createCompanyAction } from "@/app/(app)/companies/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NICHE_SUGGESTIONS } from "@/validators/company";

type State = { error?: string; success?: string } | null;

/** Criação de empresa em qualquer nicho — o campo de nicho é texto livre. */
export function CreateCompanyForm() {
  const [state, formAction, pending] = useActionState<State, FormData>(createCompanyAction, null);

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

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="name">Nome da empresa *</Label>
          <Input
            id="name"
            name="name"
            required
            minLength={2}
            maxLength={160}
            placeholder="Ex.: Studio Fit Online"
            autoFocus
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="category">Nicho / segmento *</Label>
          <Input
            id="category"
            name="category"
            required
            minLength={2}
            maxLength={120}
            list="niche-suggestions"
            placeholder="Qualquer nicho — você escolhe (ex.: confeitaria artesanal)"
          />
          <datalist id="niche-suggestions">
            {NICHE_SUGGESTIONS.map((niche) => (
              <option key={niche} value={niche} />
            ))}
          </datalist>
          <p className="text-xs text-muted-foreground">
            Digite o nicho que você quiser. As sugestões são só um ponto de partida.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="website">Site</Label>
          <Input id="website" name="website" maxLength={300} placeholder="suaempresa.com.br" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">E-mail comercial</Label>
          <Input id="email" name="email" type="email" maxLength={200} placeholder="contato@empresa.com.br" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Telefone</Label>
          <Input id="phone" name="phone" maxLength={40} placeholder="(11) 98765-4321" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="city">Cidade</Label>
          <Input id="city" name="city" maxLength={120} placeholder="São Paulo" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="state">Estado</Label>
          <Input id="state" name="state" maxLength={120} placeholder="SP" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="addressLine">Endereço</Label>
          <Input id="addressLine" name="addressLine" maxLength={240} placeholder="Rua, número, bairro" />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Descrição do negócio</Label>
        <textarea
          id="description"
          name="description"
          maxLength={2000}
          rows={3}
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/50"
          placeholder="O que a empresa vende, para quem, e o que a diferencia."
        />
      </div>

      <Button type="submit" disabled={pending} className="gap-2">
        <Building2 className="size-4" aria-hidden="true" />
        {pending ? "Salvando…" : "Criar empresa"}
      </Button>
    </form>
  );
}
