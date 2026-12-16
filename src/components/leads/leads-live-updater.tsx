"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Radio } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Atualização em tempo real da página de leads: polling a cada 15s para
 * mostrar novos leads captados (importação CSV, captura pública, discovery)
 * sem recarregar a página. O indicador mostra quando há novidades.
 */
export function LeadsLiveUpdater({ totalInicial }: { totalInicial: number }) {
  const router = useRouter();
  const [totalAtual, setTotalAtual] = useState(totalInicial);
  const [aoVivo, setAoVivo] = useState(false);

  useEffect(() => {
    let ativo = true;
    const interval = setInterval(async () => {
      if (!ativo) return;
      try {
        const response = await fetch("/api/leads/count", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { total: number };
        if (data.total !== totalAtual) {
          setTotalAtual(data.total);
          setAoVivo(true);
          // Atualiza a página (dados frescos do servidor) sem recarregar tudo
          router.refresh();
        }
      } catch {
        // rede indisponível — mantém o último estado conhecido
      }
    }, 15_000);
    return () => {
      ativo = false;
      clearInterval(interval);
    };
  }, [router, totalAtual]);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
        aoVivo
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
          : "border-border bg-secondary/40 text-muted-foreground"
      )}
      title="Atualização automática a cada 15 segundos — novos leads aparecem aqui em tempo real"
    >
      <Radio className={cn("size-3", aoVivo && "animate-pulse")} aria-hidden="true" />
      {aoVivo ? "ao vivo" : "tempo real"}
      <span className="font-semibold">{totalAtual}</span>
    </span>
  );
}
