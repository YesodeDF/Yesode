import type { SupportedLang } from '../../../../packages/shared/src/i18n/SiteRoutes.ts';

export const PRODUCT_SLUGS = ['fluxo', 'search-intelligence'] as const;
export type ProductSlug = (typeof PRODUCT_SLUGS)[number];

interface ProductDiscoveryContent {
  title: string;
  heading: string;
  description: string;
  detail: string;
  availability: string;
}
export const PRODUCT_DISCOVERY: Record<ProductSlug, Record<SupportedLang, ProductDiscoveryContent>> = {
  fluxo: {
    pt: { title: 'Fluxo — gestão e agendamento | Yesode', heading: 'Fluxo: gestão e agendamento empresarial', description: 'Conheça a proposta de gestão de agendas, clientes, serviços e equipes do Fluxo by Yesode.', detail: 'O Fluxo está sendo desenvolvido para empresas prestadoras de serviços. A evolução modular prevê gestão operacional, múltiplas unidades e integrações.', availability: 'A demonstração pública de sete dias e o beta dependem da disponibilidade do ambiente externo do Fluxo.' },
    en: { title: 'Fluxo — scheduling and management | Yesode', heading: 'Fluxo: scheduling and business management', description: 'Discover the Fluxo by Yesode proposal for scheduling, customers, services and teams.', detail: 'Fluxo is being developed for service businesses. Its modular roadmap includes operations, multiple locations and integrations.', availability: 'The seven-day public demo and beta depend on the availability of the external Fluxo environment.' },
    es: { title: 'Fluxo — gestión y agenda | Yesode', heading: 'Fluxo: agenda y gestión empresarial', description: 'Conoce la propuesta de Fluxo by Yesode para agendas, clientes, servicios y equipos.', detail: 'Fluxo se desarrolla para empresas de servicios. Su evolución modular contempla operaciones, múltiples unidades e integraciones.', availability: 'La demo pública de siete días y la beta dependen de la disponibilidad del entorno externo de Fluxo.' },
  },
  'search-intelligence': {
    pt: { title: 'Search Intelligence — SEO e GEO | Yesode', heading: 'Yesode Search Intelligence', description: 'Conheça a proposta de auditoria técnica de SEO, indexação e visibilidade em buscadores e IA para empresas.', detail: 'O produto comercial está em preparação a partir do motor de análise interno da Yesode. O escopo prevê projetos, auditorias técnicas, histórico e recomendações priorizadas.', availability: 'O workspace comercial ainda não está disponível. Não oferecemos acesso ao Console administrativo.' },
    en: { title: 'Search Intelligence — SEO and GEO | Yesode', heading: 'Yesode Search Intelligence platform', description: 'Discover the proposed technical SEO, indexation and AI search visibility product for businesses.', detail: 'The commercial product is being prepared from Yesode’s internal analysis engine. Planned capabilities include projects, technical audits, history and prioritized recommendations.', availability: 'The commercial workspace is not available yet. Administrative Console access is not offered.' },
    es: { title: 'Search Intelligence — SEO y GEO | Yesode', heading: 'Plataforma Yesode Search Intelligence', description: 'Conoce la propuesta de auditoría técnica SEO, indexación y visibilidad en buscadores e IA para empresas.', detail: 'El producto comercial se prepara a partir del motor interno de análisis de Yesode. Prevé proyectos, auditorías, historial y recomendaciones priorizadas.', availability: 'El espacio comercial todavía no está disponible. No se ofrece acceso a la consola administrativa.' },
  },
};
