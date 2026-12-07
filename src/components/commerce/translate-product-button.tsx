"use client";

import { useActionState, useState } from "react";
import { Languages, Check } from "lucide-react";

import { translateProductAction } from "@/app/(app)/products/[id]/translate-actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LANGUAGE_LABELS, type TargetLanguage } from "@/lib/translate-types";

type State = {
  error?: string;
  result?: {
    language: string;
    name: string;
    description: string | null;
    targetAudience: string | null;
    sellingArguments: string[];
    mode: string;
  };
} | null;

/** Botão "Traduzir para outro idioma" — traduz a oferta para o país de destino. */
export function TranslateProductButton({ productId }: { productId: string }) {
  const [state, formAction, pending] = useActionState<State, FormData>(
    translateProductAction,
    null
  );
  const [language, setLanguage] = useState<TargetLanguage>("en");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as TargetLanguage)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          aria-label="Idioma de destino"
        >
          {Object.entries(LANGUAGE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <form action={formAction} className="inline">
          <input type="hidden" name="productId" value={productId} />
          <input type="hidden" name="language" value={language} />
          <Button type="submit" variant="outline" className="gap-2" disabled={pending}>
            <Languages className="size-4" aria-hidden="true" />
            {pending ? "Traduzindo…" : "Traduzir oferta"}
          </Button>
        </form>
      </div>

      {state?.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      {state?.result && (
        <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-emerald-300">
              Oferta traduzida ({LANGUAGE_LABELS[state.result.language as TargetLanguage]})
            </p>
            <Badge variant="secondary">{state.result.mode === "ai" ? "IA real" : "modo demonstração"}</Badge>
          </div>
          <div className="space-y-2 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Nome</p>
              <p className="font-medium">{state.result.name}</p>
            </div>
            {state.result.description && (
              <div>
                <p className="text-xs text-muted-foreground">Descrição</p>
                <p className="leading-relaxed">{state.result.description}</p>
              </div>
            )}
            {state.result.targetAudience && (
              <div>
                <p className="text-xs text-muted-foreground">Público-alvo</p>
                <p>{state.result.targetAudience}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-muted-foreground">Argumentos de venda</p>
              <ul className="mt-1 space-y-1">
                {state.result.sellingArguments.map((arg, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    {arg}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
