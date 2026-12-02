import { LogOut } from "lucide-react";

import { signOutAction } from "@/app/actions";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { ORG_ROLES, type MemberRoleKey } from "@/lib/constants";

import { OrgSwitcher } from "./org-switcher";

/** Iniciais do e-mail para o avatar (ex.: "ana@x.com" → "AN"). */
function initialsFromEmail(email: string): string {
  const name = email.split("@")[0] ?? "";
  const parts = name.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "?";
}

export function AppTopbar({
  organizationList,
  activeOrgId,
  userEmail,
  role,
}: {
  organizationList: { id: string; name: string }[];
  activeOrgId: string;
  userEmail?: string;
  role: string;
}) {
  const roleLabel = ORG_ROLES[role as MemberRoleKey] ?? role;

  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <OrgSwitcher organizations={organizationList} activeId={activeOrgId} />
          <span className="hidden rounded-md border border-border/70 bg-secondary/60 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:inline-flex">
            {roleLabel}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <NotificationBell />
          {userEmail && (
            <span className="hidden max-w-48 truncate text-sm text-muted-foreground md:inline">
              {userEmail}
            </span>
          )}
          {/* Avatar com iniciais — identidade visual consistente */}
          {userEmail && (
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 select-none items-center justify-center rounded-full bg-gradient-to-br from-blue-500 via-violet-500 to-cyan-400 text-[11px] font-bold text-white shadow-md shadow-blue-500/20"
              title={userEmail}
            >
              {initialsFromEmail(userEmail)}
            </span>
          )}
          <span aria-hidden="true" className="hidden h-6 w-px bg-border md:block" />
          <form action={signOutAction}>
            <button
              type="submit"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              title="Encerrar sessão"
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
