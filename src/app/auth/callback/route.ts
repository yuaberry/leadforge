import { NextResponse } from "next/server";

import { createSupabaseServerClient } from "@/server/auth/server-client";

/**
 * Retorno do OAuth (Google/GitHub).
 * O código de autorização (PKCE) é trocado por uma sessão autenticada
 * pelo Supabase; os cookies são gravados no response.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  const errorDescription = url.searchParams.get("error_description");

  if (error) {
    const params = new URLSearchParams({ error: errorDescription ?? error });
    return NextResponse.redirect(new URL(`/login?${params.toString()}`, url.origin));
  }

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

    if (!exchangeError) {
      return NextResponse.redirect(new URL("/dashboard", url.origin));
    }

    const params = new URLSearchParams({ error: exchangeError.message });
    return NextResponse.redirect(new URL(`/login?${params.toString()}`, url.origin));
  }

  return NextResponse.redirect(new URL("/login?error=missing_code", url.origin));
}
