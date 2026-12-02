"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";

import { affiliateProductAction } from "@/app/(app)/marketplace/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type State = { error?: string; link?: string; label?: string } | null;

/** Botão "Afiliar-se": gera o link rastreado e permite copiar com um clique. */
export function AffiliateButton({ productId, productName }: { productId: string; productName: string }) {
  const [state, formAction, pending] = useActionState<State, FormData>(affiliateProductAction, null);
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    if (!state?.link) return;
    await navigator.clipboard.writeText(state.link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="space-y-2">
      <form action={formAction}>
        <input type="hidden" name="productId" value={productId} />
        <Button type="submit" variant={state?.link ? "outline" : "default"} className="w-full gap-2" disabled={pending}>
          <Link2 className="size-4" aria-hidden="true" />
          {pending ? "Gerando link…" : state?.link ? "Gerar outro link" : "Afiliar-se e gerar link"}
        </Button>
      </form>

      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      {state?.link && (
        <div className="space-y-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
          <p className="text-xs font-medium text-emerald-300">
            Link de afiliado de {state.label ?? productName} pronto:
          </p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-background/70 px-2 py-1.5 text-xs text-muted-foreground">
              {state.link}
            </code>
            <Button type="button" size="sm" variant="outline" className="shrink-0 gap-1.5" onClick={copyLink}>
              {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
              {copied ? "Copiado" : "Copiar"}
            </Button>
          </div>
          <p className="text-[11px] leading-snug text-muted-foreground">
            Cada clique é registrado e a venda entra atribuída a este link no seu dashboard.
          </p>
        </div>
      )}
    </div>
  );
}
