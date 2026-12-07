export type SeoDimensionId =
  | 'technical_health'
  | 'indexation_quality'
  | 'content_relevance'
  | 'organic_performance'
  | 'external_links_signals'
  | 'ai_visibility'
  | 'commercial_conversion';

export interface SeoDimensionMeta {
  id: SeoDimensionId;
  label: string;
  availableInMvp: boolean;
  requiresNote?: string;
}

export const SEO_DIMENSIONS: readonly SeoDimensionMeta[] = [
  {
    id: 'technical_health',
    label: 'Saúde Técnica',
    availableInMvp: true,
  },
  {
    id: 'indexation_quality',
    label: 'Qualidade de Indexação',
    availableInMvp: true,
  },
  {
    id: 'content_relevance',
    label: 'Conteúdo e Relevância',
    availableInMvp: true,
  },
  {
    id: 'organic_performance',
    label: 'Desempenho Orgânico',
    availableInMvp: false,
    requiresNote: 'Disponível na Fase 3 (GSC / Bing REST).',
  },
  {
    id: 'external_links_signals',
    label: 'Perfil de Links e Sinais Externos',
    availableInMvp: false,
    requiresNote: 'Estimativa de provedor externo (Fase 4).',
  },
  {
    id: 'ai_visibility',
    label: 'Visibilidade em IA',
    availableInMvp: false,
    requiresNote: 'Observações amostrais periódicas (Fase 5).',
  },
  {
    id: 'commercial_conversion',
    label: 'Conversão Comercial',
    availableInMvp: false,
    requiresNote: 'Dimensão futura dependente de instrumentação analytics/CRM.',
  },
] as const;
