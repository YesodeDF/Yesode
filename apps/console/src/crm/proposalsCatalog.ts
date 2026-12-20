export interface CommercialProposalItem {
  id: string;
  title: string;
  client: string;
  routePath: string;
  status: string;
  visibility: string;
  highlights: string[];
  whatsappUrl?: string;
}

export const SITE_BASE_URL = (
  import.meta.env.VITE_SITE_URL || 'https://yesode.com'
).replace(/\/+$/, '');

export const COMMERCIAL_PROPOSALS: CommercialProposalItem[] = [
  {
    id: 'yesode-gelai',
    title: 'YESODE × GELAÍ — Transformação Digital e Crescimento Comercial',
    client: 'Gelaí — Açaí na Garrafa (@gelai.oficiall)',
    routePath: '/pt/proposta/gelai',
    status: 'Pronta para reunião',
    visibility: 'Privada (noindex)',
    highlights: [
      'Demo Loja Digital Mobile-First',
      'Simulador WhatsApp Inteligente',
      'Painel de Gestão (Fase 4)',
      'Plano por Etapas (Fases 0–4)',
      'Roteiro de Descoberta (16 perguntas)',
    ],
    whatsappUrl: 'https://wa.me/5519992972817',
  },
];
