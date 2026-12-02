/**
 * Autenticação é SOMENTE OAuth (Google/GitHub) — ver src/app/(auth)/actions.ts.
 *
 * Não há schemas de e-mail/senha: o LeadForge não coleta credenciais próprias.
 * Os tipos abaixo permanecem para compatibilidade de telas que exibem
 * mensagens de estado de autenticação.
 */

/** Estado compartilhado entre Server Actions de auth e formulários (useActionState). */
export type AuthState = { error?: string; success?: string } | null;
