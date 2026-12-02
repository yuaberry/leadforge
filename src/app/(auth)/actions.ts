"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";

import { CONFIG_PENDING_MESSAGE, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/server/auth/server-client";

export type OAuthProvider = "google" | "github";

const SUPPORTED_PROVIDERS: OAuthProvider[] = ["google", "github"];

/**
 * Login/cadastro SOMENTE via OAuth (Google, GitHub).
 *
 * O LeadForge não coleta senhas — a autenticação fica com o provedor
 * (Google/GitHub), que devolve o usuário já verificado. Isso elimina o
 * formulário manual de e-mail/senha e o risco de senha vazada.
 *
 * O redirect para o provedor acontece no servidor: a URL devolvida pelo
 * Supabase já carrega state + code_verifier (PKCE) nos cookies httpOnly.
 */
export async function signInWithOAuthAction(provider: OAuthProvider): Promise<void> {
  if (!SUPPORTED_PROVIDERS.includes(provider)) {
    throw new Error("Provedor de login não suportado.");
  }
  if (!isSupabaseConfigured()) {
    throw new Error(CONFIG_PENDING_MESSAGE);
  }

  const headerStore = await headers();
  const host = headerStore.get("host");
  const protocol = headerStore.get("x-forwarded-proto") ?? "http";
  // A origem DEVE ser o host da requisição (o domínio que o usuário está
  // acessando). Usar NEXT_PUBLIC_APP_URL (inlined no build) quebrava o PKCE
  // no app desktop: o cookie do code_verifier era salvo em 127.0.0.1 e o
  // callback ia para localhost — domínios diferentes, cookie não encontrado.
  const origin = host ? `${protocol}://${host}` : (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:4210");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${origin}/auth/callback`,
      // skipBrowserRedirect: a URL é retornada para fazermos o redirect aqui,
      // evitando que o Supabase redirecione sozinho fora do request scope.
      skipBrowserRedirect: true,
    },
  });

  if (error) {
    throw new Error(
      error.message === "Unsupported provider: Provider is not enabled"
        ? `Login com ${provider === "google" ? "Google" : "GitHub"} ainda não está habilitado neste projeto Supabase. Ative o provedor em Authentication → Providers.`
        : error.message
    );
  }

  if (!data.url) {
    throw new Error("Não foi possível iniciar o login. Tente novamente.");
  }

  redirect(data.url);
}
