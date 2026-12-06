import { Sparkles } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Etiqueta de produto gerado com ajuda de IA (como os concorrentes).
 * Exibida quando o produto foi criado com ajuda de inteligência artificial.
 */
export function AiBadge({ className }: { className?: string }) {
  return (
    <span
      title="Produto gerado com ajuda de inteligência artificial"
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-300",
        className
      )}
    >
      <Sparkles className="size-3" aria-hidden="true" />
      IA
    </span>
  );
}
