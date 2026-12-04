/**
 * Configurações da organização — armazenadas em organizations.settings (JSONB).
 * O zod schema correspondente está em src/validators/org.ts.
 */

export type BusinessMode = "affiliate" | "own" | "both";

export type OrgChannels = {
  email: boolean;
  whatsapp: boolean;
};

export type OrgDream = {
  name: string;
  amount: number | null;
  imageUrl: string | null;
  productUrl: string | null;
};

export type OrgGoalSettings = {
  /** % da comissão de cada venda paga que alimenta a meta ativa (0-100). */
  autoAllocatePercent: number;
  /** Meta que recebe a alocação automática. */
  targetGoalId: string | null;
};

export type OrgSettings = {
  businessMode: BusinessMode | null;
  categories: string[];
  channels: OrgChannels;
  dream: OrgDream | null;
  dreamSkipped: boolean;
  onboardedAt: string | null;
  scoreWeights: OrgScoreWeights;
  goalSettings: OrgGoalSettings;
  /** Contato para notificações de vendas/metas (e-mail + WhatsApp). */
  contact: OrgContact;
  /** CNPJ (empresa) ou autônomo (pessoa física) — muda a tabela de taxas. */
  accountType: AccountType;
  /** Recebimento direto com Pix (checkout próprio, sem intermediário). */
  pix: OrgPix;
};

/** Configuração de recebimento via Pix direto (venda sem plataforma). */
export type OrgPix = {
  /** Chave Pix do recebedor (CPF/CNPJ, e-mail, telefone ou aleatória). */
  key: string | null;
  /** Nome do beneficiário exibido no QR/cópia e no comprovante. */
  name: string | null;
  /** Cidade do beneficiário (exigida pelo padrão EMV Pix). */
  city: string | null;
};

export type OrgContact = {
  /** E-mail que recebe as notificações (default: e-mail do owner). */
  email: string | null;
  /** WhatsApp para avisos de venda/meta (E.164 sem "+": 5511999999999). */
  phone: string | null;
};

/** company = CNPJ · individual = autônomo (pessoa física). */
export type AccountType = "company" | "individual";

/** Pesos de scoring — chaves de ScoreWeightKey com valores 0..100. */
export type OrgScoreWeights = Record<string, number>;

export const DEFAULT_ORG_SETTINGS: OrgSettings = {
  businessMode: null,
  categories: [],
  channels: { email: false, whatsapp: false },
  dream: null,
  dreamSkipped: false,
  onboardedAt: null,
  scoreWeights: {},
  goalSettings: { autoAllocatePercent: 0, targetGoalId: null },
  contact: { email: null, phone: null },
  accountType: "individual",
  pix: { key: null, name: null, city: null },
};

/** Categorias sugeridas no onboarding (o usuário pode escolher qualquer uma). */
export const BUSINESS_CATEGORIES = [
  "Infoprodutos",
  "Cursos online",
  "E-books",
  "Mentorias",
  "SaaS / Software",
  "Serviços",
  "Automação / IA",
  "E-commerce",
  "Outro",
] as const;
