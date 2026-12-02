-- ============================================================
-- LEADFORGE — Notificações ao vivo (vendas, metas, campanhas)
-- ============================================================
-- In-app (sino na topbar) + e-mail/WhatsApp/SMS conforme os canais da org.
-- RLS: cada org só lê/atualiza as próprias notificações.

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  type text NOT NULL,                 -- sale_approved | sale_refunded | goal_reached | campaign_batch | system
  title text NOT NULL,
  body text,
  channel text NOT NULL DEFAULT 'in_app', -- in_app | email | whatsapp | sms
  status text NOT NULL DEFAULT 'unread',  -- unread | read
  payload jsonb DEFAULT '{}'::jsonb NOT NULL,
  read_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_org_status_idx
  ON public.notifications (organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_org_created_idx
  ON public.notifications (organization_id, created_at DESC);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_select ON public.notifications;
CREATE POLICY notifications_select ON public.notifications
  FOR SELECT TO authenticated
  USING (public.is_org_member(organization_id));

DROP POLICY IF EXISTS notifications_insert ON public.notifications;
CREATE POLICY notifications_insert ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.is_org_member(organization_id));

DROP POLICY IF EXISTS notifications_update ON public.notifications;
CREATE POLICY notifications_update ON public.notifications
  FOR UPDATE TO authenticated
  USING (public.is_org_member(organization_id))
  WITH CHECK (public.is_org_member(organization_id));
--> statement-breakpoint
