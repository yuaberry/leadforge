import type { Metadata } from "next";

import { OAuthForm } from "@/components/auth/oauth-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Criar conta",
};

export default function SignupPage() {
  return (
    <Card className="glass-strong shadow-elevated">
      <CardHeader className="pb-4">
        <CardTitle className="text-2xl">Crie sua conta</CardTitle>
        <CardDescription>
          Sua operação de vendas começa com um clique — entre com Google ou GitHub.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <OAuthForm />
      </CardContent>
    </Card>
  );
}
