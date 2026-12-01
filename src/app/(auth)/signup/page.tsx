import type { Metadata } from "next";

import { SignupForm } from "@/components/auth/signup-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Criar conta",
};

export default function SignupPage() {
  return (
    <Card className="glass-strong shadow-elevated">
      <CardHeader>
        <CardTitle className="text-2xl">Criar sua conta</CardTitle>
        <CardDescription>
          Comece a forjar suas vendas — o primeiro passo para a conquista.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SignupForm />
      </CardContent>
    </Card>
  );
}
