import { CheckCircle2, ShieldCheck, Sparkles, TrendingUp } from "lucide-react";

import { Logo } from "@/components/layout/logo";

/**
 * Layout de autenticação em split-screen.
 * Painel esquerdo: identidade visual e proposta de valor.
 * Painel direito: o formulário (children).
 * Em telas pequenas, apenas o formulário com o logo no topo.
 */
export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="flex min-h-screen">
      {/* Painel de marca (oculto em telas pequenas) */}
      <aside className="relative hidden w-1/2 flex-col justify-between overflow-hidden border-r border-white/10 bg-card/40 p-12 lg:flex">
        <div className="bg-aurora absolute inset-0" aria-hidden="true" />
        <div className="bg-grid absolute inset-0 opacity-40" aria-hidden="true" />
        <div
          className="absolute -left-32 top-1/3 size-[480px] rounded-full bg-blue-600/15 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-24 right-0 size-[360px] rounded-full bg-violet-600/15 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative">
          <Logo />
        </div>

        <div className="relative max-w-md">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-blue-200">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Find. Qualify. Personalize. Convert.
          </div>
          <h1 className="text-4xl font-bold leading-[1.1] tracking-tight">
            Venda em massa.
            <br />
            Converta alto.
            <br />
            <span className="text-gradient">Conquiste o que sempre quis.</span>
          </h1>
          <p className="mt-5 text-base leading-relaxed text-muted-foreground">
            O LeadForge encontra e qualifica leads com IA, recomenda o produto certo,
            gera mensagens personalizadas e mostra cada real entrando — direto na sua meta.
          </p>

          <ul className="mt-8 space-y-3.5">
            {[
              { icon: TrendingUp, text: "Lucro em tempo real, comissão por comissão" },
              { icon: CheckCircle2, text: "IA que recomenda o produto certo para cada lead" },
              { icon: ShieldCheck, text: "LGPD-first: consentimento, opt-out e aprovação humana" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-muted-foreground">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5">
                  <Icon className="size-4 text-blue-300" aria-hidden="true" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative">
          <div className="glass-strong rounded-2xl p-5">
            <p className="text-sm leading-relaxed text-muted-foreground">
              “Cada venda que entra sobe a barra da minha meta. É a primeira vez que eu vejo
              o caminho entre o lead e o que eu quero conquistar.”
            </p>
            <div className="mt-4 flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-500 text-xs font-bold text-white">
                LF
              </div>
              <div>
                <p className="text-sm font-medium">Feito para quem quer conquistar mais</p>
                <p className="text-xs text-muted-foreground">Yua Devs · LeadForge</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Painel do formulário */}
      <main className="relative flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="bg-aurora absolute inset-0 lg:hidden" aria-hidden="true" />
        <div className="bg-grid absolute inset-0 opacity-40 lg:hidden" aria-hidden="true" />

        <div className="relative w-full max-w-sm">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
