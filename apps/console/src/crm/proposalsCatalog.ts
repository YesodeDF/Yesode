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
    title: 'YESODE × GELAÍ — Apresentação Institucional Personalizada',
    client: 'Gelaí — Açaí na Garrafa (@gelai.oficiall)',
    routePath: '/pt/proposta/gelai',
    status: '1ª Reunião (Descoberta)',
    visibility: 'Privada (noindex)',
    highlights: [
      'Quem somos & No que acreditamos',
      'Por que o Gelaí',
      '4 Frentes de Ajuda (sem pacote obrigatório)',
      'Metodologia Yesode (5 passos)',
      'Equipe: Filipe, Davi e Beatriz',
    ],
    whatsappUrl: 'https://wa.me/5519992972817',
  },
];
