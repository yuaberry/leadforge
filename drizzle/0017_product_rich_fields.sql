-- ============================================================
-- LEADFORGE — Campos ricos de produto/infoproduto + tag de IA
-- ============================================================
-- Detalhes do infoproduto (formato, carga horária, garantia, bônus,
-- requisitos, entrega) e a etiqueta de geração com IA (como os
-- concorrentes sinalizam produtos criados com ajuda de IA).

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS content_format text,
  ADD COLUMN IF NOT EXISTS duration_hours numeric(6,2),
  ADD COLUMN IF NOT EXISTS language text DEFAULT 'pt-BR',
  ADD COLUMN IF NOT EXISTS guarantee_days integer,
  ADD COLUMN IF NOT EXISTS bonuses jsonb DEFAULT '[]'::jsonb NOT NULL,
  ADD COLUMN IF NOT EXISTS requirements text,
  ADD COLUMN IF NOT EXISTS delivery_type text,
  ADD COLUMN IF NOT EXISTS ai_assisted boolean DEFAULT false NOT NULL;
--> statement-breakpoint
