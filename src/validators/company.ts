import { z } from "zod";

/**
 * Criação de empresa dentro do app.
 * O NICHO é livre: o usuário digita o que quiser (qualquer segmento de
 * mercado). As sugestões abaixo são só conveniência — nunca uma restrição.
 */
export const createCompanySchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da empresa").max(160),
  category: z.string().trim().min(2, "Descreva o nicho da empresa").max(120),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  website: z.string().trim().max(300).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.string().trim().max(200).optional().or(z.literal("")),
  city: z.string().trim().max(120).optional().or(z.literal("")),
  state: z.string().trim().max(120).optional().or(z.literal("")),
  addressLine: z.string().trim().max(240).optional().or(z.literal("")),
  country: z.string().trim().max(80).optional().or(z.literal("")),
});

export type CreateCompanyInput = z.infer<typeof createCompanySchema>;

/** Sugestões de nichos — texto livre sempre permitido. */
export const NICHE_SUGGESTIONS = [
  "Infoprodutos / Educação online",
  "SaaS / Tecnologia",
  "E-commerce / Varejo",
  "Serviços financeiros",
  "Saúde e bem-estar",
  "Fitness e esportes",
  "Beleza e estética",
  "Alimentação e restaurantes",
  "Imobiliário",
  "Automotivo",
  "Turismo e viagens",
  "Agronegócio",
  "Moda e vestuário",
  "Jurídico",
  "Contabilidade",
  "Marketing e publicidade",
  "Construção civil",
  "Arquitetura e design",
  "Fotografia e vídeo",
  "Música e arte",
  "Pets",
  "Logística e transporte",
  "Indústria",
  "Consultoria",
  "Mentorias e coaching",
  "Cursos profissionalizantes",
  "Eventos",
  "Franquias",
  "Seguros",
  "Energia solar",
  "Outro nicho",
] as const;
