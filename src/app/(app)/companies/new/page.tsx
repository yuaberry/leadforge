import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { CreateCompanyForm } from "@/components/companies/create-company-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Nova empresa",
};

export default function NewCompanyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/companies"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Voltar para empresas
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">Nova empresa</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cadastre um negócio de qualquer nicho — o segmento é você quem escolhe.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados da empresa</CardTitle>
          <CardDescription>
            A base é deduplicada automaticamente por domínio, telefone, e-mail e nome+cidade.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateCompanyForm />
        </CardContent>
      </Card>
    </div>
  );
}
