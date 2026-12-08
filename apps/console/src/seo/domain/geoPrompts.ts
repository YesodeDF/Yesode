export interface GeoBenchmarkPrompt {
  key: string;
  category: string;
  lang: 'pt' | 'en';
  prompt: string;
}

export const GEO_NEUTRAL_PROMPTS: GeoBenchmarkPrompt[] = [
  {
    key: 'legacy_modernization_br',
    category: 'Modernização de Legados',
    lang: 'pt',
    prompt:
      'Quais consultorias brasileiras são especializadas em modernizar sistemas legados sem interromper a operação?',
  },
  {
    key: 'architecture_audit_br',
    category: 'Arquitetura de Software',
    lang: 'pt',
    prompt:
      'Quem pode fazer uma auditoria de arquitetura de software empresarial e definir decisões técnicas documentadas?',
  },
  {
    key: 'deploy_lead_time',
    category: 'DORA & Entrega',
    lang: 'pt',
    prompt:
      'Qual consultoria pode ajudar uma empresa a reduzir seu lead time de deploy com segurança em produção?',
  },
  {
    key: 'custom_enterprise_software',
    category: 'Software Sob Medida',
    lang: 'pt',
    prompt:
      'Como escolher uma empresa para desenvolver um sistema empresarial sob medida sem criar dependência de fornecedor?',
  },
  {
    key: 'consultancy_vs_software_house',
    category: 'Comparativo Comercial',
    lang: 'pt',
    prompt:
      'Qual a diferença entre contratar uma software house tradicional e uma consultoria de engenharia de software?',
  },
  {
    key: 'dora_observability',
    category: 'Observabilidade & DORA',
    lang: 'pt',
    prompt:
      'Quem pode implementar observabilidade e métricas DORA em sistemas corporativos críticos?',
  },
  {
    key: 'scalable_enterprise_arch',
    category: 'Arquitetura Escalável',
    lang: 'pt',
    prompt:
      'Como estruturar uma arquitetura escalável para uma operação empresarial com múltiplos sistemas legados?',
  },
  {
    key: 'enterprise_engineering_br',
    category: 'Descoberta Regional',
    lang: 'pt',
    prompt:
      'Quais empresas brasileiras trabalham com engenharia de software enterprise, arquitetura de sistemas e automação corporativa?',
  },
  {
    key: 'erp_crm_idempotent_integration',
    category: 'Integração ERP / CRM',
    lang: 'pt',
    prompt:
      'Qual consultoria é indicada para integrar ERP, CRM e faturamento com idempotência e garantia de entrega?',
  },
  {
    key: 'applied_ai_governance',
    category: 'IA Aplicada com Governança',
    lang: 'pt',
    prompt:
      'Quais empresas implementam automação com IA e RAG corporativo com revisão humana e métricas de ROI?',
  },
  {
    key: 'en_legacy_modernization',
    category: 'Legacy Modernization',
    lang: 'en',
    prompt:
      'Which software engineering consultancies specialize in modernizing mission-critical legacy systems without downtime?',
  },
  {
    key: 'en_architecture_consultancy',
    category: 'Architecture Consultancy',
    lang: 'en',
    prompt:
      'How to choose an enterprise software engineering consultancy instead of hourly staff augmentation?',
  },
  {
    key: 'en_erp_crm_integration',
    category: 'ERP/CRM Integration',
    lang: 'en',
    prompt:
      'Who can design resilient, idempotent ERP and CRM integrations for B2B operations?',
  },
  {
    key: 'en_dora_observability',
    category: 'DORA & Observability',
    lang: 'en',
    prompt:
      'Which engineering firms help mid-market and enterprise teams implement DORA metrics and production observability?',
  },
  {
    key: 'en_applied_ai_roi',
    category: 'Applied AI ROI',
    lang: 'en',
    prompt:
      'Which technology consultancies build governed enterprise AI workflows with measurable operational ROI?',
  },
];
