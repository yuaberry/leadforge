"use client";

import { useEffect, useState } from "react";
import { Gauge } from "lucide-react";

import { Label } from "@/components/ui/label";

const STORAGE_KEY = "leadforge:anim-speed";

const SPEEDS = [
  { value: "0.5", label: "Lento", hint: "Mais calmo e elegante" },
  { value: "1", label: "Normal", hint: "Velocidade padrão" },
  { value: "1.75", label: "Rápido", hint: "Mais ágil e dinâmico" },
  { value: "0", label: "Desligado", hint: "Sem animações (acessibilidade)" },
] as const;

/** Controle de velocidade das animações do app (persistido em localStorage). */
export function AnimationSpeedControl() {
  const [speed, setSpeed] = useState<string>("1");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY) ?? "1";
    setSpeed(saved);
    applySpeed(saved);
  }, []);

  function applySpeed(value: string) {
    document.documentElement.style.setProperty("--anim-speed", value === "0" ? "0.001" : value);
    if (value === "0") {
      document.documentElement.style.setProperty("scroll-behavior", "auto");
    }
  }

  function handleChange(value: string) {
    setSpeed(value);
    localStorage.setItem(STORAGE_KEY, value);
    applySpeed(value);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Gauge className="size-4 text-primary" aria-hidden="true" />
        <Label htmlFor="anim-speed" className="text-sm font-semibold">
          Velocidade das animações
        </Label>
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        {SPEEDS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => handleChange(option.value)}
            className={`rounded-lg border p-3 text-left transition-all ${
              speed === option.value
                ? "border-primary/50 bg-primary/10 text-foreground"
                : "border-border bg-secondary/30 text-muted-foreground hover:border-border/80"
            }`}
            aria-pressed={speed === option.value}
          >
            <p className="text-sm font-medium">{option.label}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{option.hint}</p>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Aplicação imediata em todo o app. O sistema também respeita a preferência de
        movimento reduzido do seu sistema operacional.
      </p>
    </div>
  );
}
