import type { Metadata } from "next";

import { OAuthForm } from "@/components/auth/oauth-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Entrar",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <Card className="glass-strong shadow-elevated">
      <CardHeader className="pb-4">
        <CardTitle className="text-2xl">Bem-vindo ao LeadForge</CardTitle>
        <CardDescription>
          Entre com sua conta do Google ou GitHub. Sem senha, sem formulário.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <OAuthForm errorMessage={error} />
      </CardContent>
    </Card>
  );
}
