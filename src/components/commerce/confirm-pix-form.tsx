"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";

import { confirmPixPaymentAction } from "@/app/pay/[token]/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type State = { error?: string; success?: string } | null;

/** Formulário "Já paguei": o comprador confirma e a venda entra no app. */
export function ConfirmPixForm({ token, productName }: { token: string; productName: string }) {
  const [state, formAction, pending] = useActionState<State, FormData>(
    confirmPixPaymentAction,
    null
  );

  if (state?.success) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
        <CheckCircle2 className="size-10 text-emerald-400" aria-hidden="true" />
        <p className="font-semibold text-emerald-300">{state.success}</p>
        <p className="text-xs text-muted-foreground">
          Seu pedido de {productName} foi registrado. O vendedor confirma o recebimento do Pix.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="customerName">Seu nome</Label>
        <Input id="customerName" name="customerName" required minLength={2} maxLength={160} placeholder="Nome completo" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="customerEmail">Seu e-mail</Label>
        <Input id="customerEmail" name="customerEmail" type="email" required maxLength={200} placeholder="voce@exemplo.com" />
      </div>

      <Button type="submit" className="w-full gap-2 bg-gradient-to-r from-emerald-500 to-teal-500 font-semibold hover:opacity-95" disabled={pending}>
        <CheckCircle2 className="size-4" aria-hidden="true" />
        {pending ? "Confirmando…" : "Já paguei com Pix"}
      </Button>
      <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
        Ao confirmar, a venda é registrada automaticamente no LeadForge do vendedor.
      </p>
    </form>
  );
}
