"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCheck } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Marca todas as notificações como lidas e revalida a página. */
export function MarkAllReadButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setPending(true);
    try {
      await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <Button variant="outline" className="gap-2" onClick={handleClick} disabled={pending}>
      <CheckCheck className="size-4" aria-hidden="true" />
      {pending ? "Marcando…" : "Marcar todas como lidas"}
    </Button>
  );
}
