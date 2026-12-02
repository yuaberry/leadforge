"use client";

import { useState, useTransition } from "react";
import { ShieldCheck } from "lucide-react";

import { signInWithOAuthAction, type OAuthProvider } from "@/app/(auth)/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09A6.6 6.6 0 0 1 5.48 12c0-.72.12-1.42.36-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.99 10.99 0 0 0 12 1 11 11 0 0 0 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.55v-2.15c-3.2.7-3.87-1.35-3.87-1.35-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.12 3.05.74.81 1.18 1.84 1.18 3.1 0 4.43-2.69 5.4-5.26 5.69.42.36.79 1.06.79 2.14v3.17c0 .3.2.66.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

/**
 * Única forma de entrar no LeadForge: OAuth (Google ou GitHub).
 * Sem senha, sem formulário manual — a autenticação fica com o provedor.
 */
export function OAuthForm({ errorMessage }: { errorMessage?: string }) {
  const [error, setError] = useState<string | null>(errorMessage ?? null);
  const [pending, startTransition] = useTransition();
  const [activeProvider, setActiveProvider] = useState<OAuthProvider | null>(null);

  function handleSignIn(provider: OAuthProvider) {
    setError(null);
    setActiveProvider(provider);
    startTransition(async () => {
      try {
        await signInWithOAuthAction(provider);
      } catch (erro) {
        setError(erro instanceof Error ? erro.message : "Erro ao iniciar o login.");
        setActiveProvider(null);
      }
    });
  }

  return (
    <div className="space-y-4">
      {(error || errorMessage) && (
        <Alert variant="destructive">
          <AlertDescription>{error ?? errorMessage}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-3">
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full gap-3 border-border/80 bg-white font-medium text-slate-800 shadow-sm transition-all hover:bg-slate-50 hover:shadow-md"
          disabled={pending}
          onClick={() => handleSignIn("google")}
        >
          {activeProvider === "google" && pending ? (
            <span className="size-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" />
          ) : (
            <GoogleIcon className="size-5" />
          )}
          {activeProvider === "google" && pending ? "Abrindo o Google…" : "Continuar com o Google"}
        </Button>

        <Button
          type="button"
          variant="outline"
          className="h-11 w-full gap-3 border-border/80 font-medium shadow-sm transition-all hover:bg-secondary/60 hover:shadow-md"
          disabled={pending}
          onClick={() => handleSignIn("github")}
        >
          {activeProvider === "github" && pending ? (
            <span className="size-4 animate-spin rounded-full border-2 border-muted-foreground/40 border-t-foreground" />
          ) : (
            <GithubIcon className="size-5" />
          )}
          {activeProvider === "github" && pending ? "Abrindo o GitHub…" : "Continuar com o GitHub"}
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-border/50 bg-secondary/30 p-3 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden="true" />
        <p>
          Sua senha fica com o provedor. O LeadForge recebe apenas seu nome e e-mail
          verificado — nunca a senha da sua conta.
        </p>
      </div>
    </div>
  );
}
