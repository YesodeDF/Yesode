export interface GelaiProduct {
  id: string;
  name: string;
  category: 'acai' | 'batida' | 'sazonal' | 'combo';
  categoryLabel: string;
  description: string;
  badge?: string;
  accentColor: string;
  prices: {
    '300ml': number;
    '500ml'?: number;
  };
}

export interface GelaiPhase {
  code: string;
  title: string;
  subtitle: string;
  objective: string;
  deliverables: string[];
}

export interface GelaiWhatsAppScenario {
  id: string;
  label: string;
  userMessage: string;
  botReplies: string[];
}

export interface GelaiOpsOrder {
  id: string;
  customer: string;
  neighborhood: string;
  itemsSummary: string;
  total: number;
  channel: 'Loja Digital' | 'WhatsApp Bot';
  status: 'recebido' | 'preparo' | 'entrega' | 'concluido';
  time: string;
}

export const GELAI_WHATSAPP_NUMBER = '5519992972817';
export const GELAI_WHATSAPP_DISPLAY = '(19) 99297-2817';

export const GELAI_PILLARS = [
  {
    code: '01',
    title: 'Tecnologia',
    desc: 'Loja própria mobile-first, integrações de pagamento e painel de gestão sob medida para o crescimento da marca.',
  },
  {
    code: '02',
    title: 'Automação',
    desc: 'Atendimento estruturado no WhatsApp com consulta de sabores, regiões de entrega e registro de pedidos sem gargalo manual.',
  },
  {
    code: '03',
    title: 'Marketing',
    desc: 'Padronização visual, calendário editorial, Reels e campanhas de recompra que transformam audiência em faturamento.',
  },
];

export const GELAI_DIAGNOSIS = {
  strengths: [
    'Produto em garrafa com diferencial visual e comercial claro',
    'Identidade de marca já reconhecida na região de Hortolândia',
    'Audiência expressiva (~9.674 seguidores) e depoimentos positivos',
    'Variedade real de sabores (Tradicional, Nutella, Ovomaltine, Napolitano, Batidas e Chocolate Quente)',
    'Campanhas de engajamento ativas no perfil',
  ],
  opportunities: [
    'Pedidos concentrados manualmente no Direct e WhatsApp',
    'Ausência de vitrine digital própria no link da bio',
    'Padronização visual dos destaques e peças promocionais',
    'Controle estruturado de produção, entregas e recompra',
    'Abertura de canal para festas, empresas e revendedores',
  ],
};

export const GELAI_JOURNEY = [
  {
    step: '01',
    title: 'Instagram & Mídias',
    desc: 'Atrair, despertar desejo e padronizar a vitrine visual.',
  },
  {
    step: '02',
    title: 'WhatsApp Inteligente',
    desc: 'Responder rápido, tirar dúvidas e direcionar para o pedido.',
  },
  {
    step: '03',
    title: 'Loja Digital Gelaí',
    desc: 'Converter interesse em pedido em 3 toques, sem cadastro.',
  },
  {
    step: '04',
    title: 'Gestão de Pedidos',
    desc: 'Organizar fila de produção, horários de pico e entrega.',
  },
  {
    step: '05',
    title: 'Fidelização',
    desc: 'Estimular recompra, combos sazonais e encomendas.',
  },
];

export const GELAI_PRODUCTS: GelaiProduct[] = [
  {
    id: 'acai-tradicional',
    name: 'Açaí Tradicional na Garrafa',
    category: 'acai',
    categoryLabel: 'Açaí',
    description: 'Cremoso, gelado e pronto para beber. O clássico do Gelaí sem perder a textura.',
    badge: 'Mais pedido',
    accentColor: '#581c87',
    prices: { '300ml': 16.0, '500ml': 24.0 },
  },
  {
    id: 'acai-nutella',
    name: 'Açaí com Nutella',
    category: 'acai',
    categoryLabel: 'Açaí',
    description: 'Camadas generosas de creme de avelã original com nosso açaí artesanal na garrafa.',
    badge: 'Destaque',
    accentColor: '#6b21a8',
    prices: { '300ml': 21.0, '500ml': 29.0 },
  },
  {
    id: 'acai-ovomaltine',
    name: 'Açaí com Ovomaltine',
    category: 'acai',
    categoryLabel: 'Açaí',
    description: 'Crocância de Ovomaltine combinada com açaí cremoso de alta densidade.',
    accentColor: '#7e22ce',
    prices: { '300ml': 19.0, '500ml': 27.0 },
  },
  {
    id: 'napolitano',
    name: 'Garrafa Napolitano',
    category: 'acai',
    categoryLabel: 'Açaí',
    description: 'Três camadas equilibradas em uma apresentação visual marcante para o feed e entrega.',
    accentColor: '#9d174d',
    prices: { '300ml': 20.0, '500ml': 28.0 },
  },
  {
    id: 'batida-tropical',
    name: 'Batida Cremosa Especial',
    category: 'batida',
    categoryLabel: 'Batidas',
    description: 'Linha refrescante em garrafa selada, ideal para dias quentes e combos.',
    accentColor: '#ca8a04',
    prices: { '300ml': 15.0, '500ml': 22.0 },
  },
  {
    id: 'chocolate-quente',
    name: 'Chocolate Quente Gourmet',
    category: 'sazonal',
    categoryLabel: 'Sazonal',
    description: 'Edição cremosa 300ml para dias frios — mantém o faturamento constante o ano inteiro.',
    badge: 'Edição Gourmet',
    accentColor: '#78350f',
    prices: { '300ml': 18.0 },
  },
  {
    id: 'combo-festa',
    name: 'Pack Encomenda (10 Garrafas 300ml)',
    category: 'combo',
    categoryLabel: 'Festas & Empresas',
    description: 'Mix personalizável de sabores para aniversários, eventos corporativos e revenda local.',
    badge: 'Eventos & Atacado',
    accentColor: '#E28413',
    prices: { '300ml': 159.0 },
  },
];

export const GELAI_WHATSAPP_SCENARIOS: GelaiWhatsAppScenario[] = [
  {
    id: 'cardapio',
    label: 'Ver sabores de hoje',
    userMessage: 'Oi! Quais sabores de açaí na garrafa vocês têm hoje?',
    botReplies: [
      'Olá! Bem-vindo ao Gelaí Hortolândia. Hoje temos pronta-entrega de:\n• Tradicional (300ml / 500ml)\n• Açaí c/ Nutella\n• Açaí c/ Ovomaltine\n• Napolitano\n• Batidas e Chocolate Quente Gourmet 300ml',
      'Você pode montar seu pedido direto na vitrine em 30 segundos (sem cadastro) ou responder aqui com o sabor e o bairro!',
    ],
  },
  {
    id: 'entrega',
    label: 'Consultar entrega',
    userMessage: 'Vocês entregam no Jardim Amanda e qual a taxa?',
    botReplies: [
      'Sim! Entregamos em Hortolândia e região.\n• Jardim Amanda / Centro: taxa fixa R$ 6,00 (30–45 min)\n• Retirada agendada: sem taxa.',
      'Deseja pedir agora pela Loja Digital ou falar com um atendente?',
    ],
  },
  {
    id: 'pedido',
    label: 'Fazer pedido rápido',
    userMessage: 'Quero 2 garrafas de Açaí c/ Nutella 300ml para entrega.',
    botReplies: [
      'Pedido pré-registrado! 2× Açaí com Nutella (300ml) — Subtotal R$ 42,00.\nInforme seu bairro e forma de pagamento (Pix ou Cartão na entrega) para confirmar.',
      'Resumo enviado para a fila de preparo do Gelaí.',
    ],
  },
  {
    id: 'eventos',
    label: 'Festas e revenda',
    userMessage: 'Quero orçamento para 40 garrafas para um evento da empresa.',
    botReplies: [
      'Que legal! Para eventos e empresas trabalhamos com packs a partir de 10 garrafas com rótulo padrão ou personalizado e entrega térmica agendada.',
      'Estou encaminhando sua solicitação agora para o atendimento comercial do Gelaí confirmar disponibilidade e condições.',
    ],
  },
];

export const GELAI_INITIAL_OPS_ORDERS: GelaiOpsOrder[] = [
  {
    id: '#GL-104',
    customer: 'Mariana Costa',
    neighborhood: 'Jd. Rosolém · Hortolândia',
    itemsSummary: '2× Açaí c/ Nutella 300ml + 1× Tradicional 500ml',
    total: 66.0,
    channel: 'Loja Digital',
    status: 'preparo',
    time: '14:12',
  },
  {
    id: '#GL-105',
    customer: 'Lucas Ferreira',
    neighborhood: 'Centro · Hortolândia',
    itemsSummary: '1× Napolitano 500ml + 1× Chocolate Quente 300ml',
    total: 46.0,
    channel: 'WhatsApp Bot',
    status: 'recebido',
    time: '14:18',
  },
  {
    id: '#GL-103',
    customer: 'Empresa Vértice (Evento)',
    neighborhood: 'Parque Gabriel · Retirada',
    itemsSummary: '1× Pack Encomenda (10 Garrafas 300ml)',
    total: 159.0,
    channel: 'Loja Digital',
    status: 'entrega',
    time: '13:50',
  },
];

export const GELAI_PHASES: GelaiPhase[] = [
  {
    code: 'Fase 0',
    title: 'Descoberta do Negócio',
    subtitle: 'Diagnóstico operacional e definição de prioridades',
    objective: 'Descobrir onde a tecnologia e a comunicação realmente destravam faturamento.',
    deliverables: [
      'Mapeamento da capacidade diária de produção',
      'Análise do fluxo atual de pedidos no Direct e WhatsApp',
      'Definição do maior gargalo para atacar primeiro',
    ],
  },
  {
    code: 'Fase 1',
    title: 'Presença Digital & Conteúdo',
    subtitle: 'Transformar audiência existente em pedidos',
    objective: 'Padronizar a identidade visual e o posicionamento do @gelai.oficiall.',
    deliverables: [
      'Planejamento editorial e roteiros de Reels',
      'Padronização de destaques, bio e catálogo visual',
      'Campanhas sazonais e de prova social',
    ],
  },
  {
    code: 'Fase 2',
    title: 'Automação no WhatsApp',
    subtitle: 'Atendimento ágil sem perder vendas por demora',
    objective: 'Responder sabores, taxas e registrar pedidos automaticamente.',
    deliverables: [
      'Menu interativo com sabores, tamanhos e preços',
      'Consulta automática de região e taxa de entrega',
      'Registro estruturado e transbordo para atendente humano',
    ],
  },
  {
    code: 'Fase 3',
    title: 'E-commerce Próprio',
    subtitle: 'Canal de vendas direto 24h por dia',
    objective: 'Permitir compra em 3 toques no celular sem depender de resposta manual.',
    deliverables: [
      'Vitrine mobile-first sem cadastro obrigatório',
      'Carrinho com entrega/retirada, Pix e cupons',
      'Aba dedicada para encomendas de festas e revenda',
    ],
  },
  {
    code: 'Fase 4',
    title: 'Inteligência & Fidelização',
    subtitle: 'Gestão orientada a dados e recompra',
    objective: 'Transformar histórico de pedidos em previsibilidade e recorrência.',
    deliverables: [
      'Ranking de sabores mais vendidos e horários de pico',
      'Controle de produção/estoque de garrafas',
      'Campanhas automáticas de recompra e fidelidade',
    ],
  },
];

export const GELAI_TEAM = [
  {
    name: 'Filipe Nogueira',
    role: 'Engenharia, Arquitetura & Estratégia Tecnológica',
    scope: 'Diagnóstico técnico, arquitetura da plataforma e decisões de crescimento.',
  },
  {
    name: 'Davi Ribeiro',
    role: 'Desenvolvimento, Automação & Integrações',
    scope: 'Fluxos de WhatsApp, checkout, pagamentos e painel operacional.',
  },
  {
    name: 'Beatriz Faustino',
    role: 'Estratégia Digital, Conteúdo & Mídias Sociais',
    scope: 'Planejamento editorial, padronização visual, Reels e campanhas de conversão.',
  },
  {
    name: 'Equipe Gelaí',
    role: 'Produto, Produção, Logística & Comercial',
    scope: 'Qualidade das receitas, produção das garrafas, entregas e precificação.',
  },
];

export const GELAI_COMMERCIAL_MODELS = [
  {
    modality: 'Desenvolvimento & Implantação',
    billing: 'Escopo fechado por etapa',
    desc: 'Cada fase é contratada de forma independente, conforme a prioridade identificada na descoberta.',
  },
  {
    modality: 'Suporte Tecnológico & Infraestrutura',
    billing: 'Mensalidade recorrente',
    desc: 'Hospedagem, monitoramento, segurança e evolução contínua das integrações.',
  },
  {
    modality: 'Gestão de Mídias Digitais',
    billing: 'Mensalidade independente',
    desc: 'Frente complementar de conteúdo e posicionamento conduzida com escopo próprio.',
  },
];

export const GELAI_DISCOVERY_GROUPS = [
  {
    group: 'Negócio',
    questions: [
      'Como surgiu o Gelaí e onde você pretende chegar com a marca?',
      'Qual é o seu maior desafio atualmente?',
      'Quantas garrafas consegue produzir por dia?',
      'Pretende vender para outras cidades, empresas ou revendedores?',
    ],
  },
  {
    group: 'Operação Comercial',
    questions: [
      'Quantos pedidos recebe diariamente?',
      'Como os pedidos são registrados atualmente?',
      'Quanto tempo você dedica ao atendimento pelo WhatsApp?',
      'Como funcionam os pagamentos e as entregas?',
      'Você acredita que perde vendas por demora no atendimento?',
    ],
  },
  {
    group: 'Marketing',
    questions: [
      'Quem administra o Instagram atualmente?',
      'De onde vêm os novos clientes?',
      'Você já investe em conteúdo ou anúncios?',
      'Consegue identificar quais clientes voltam a comprar?',
    ],
  },
  {
    group: 'Investimento & Objetivos',
    questions: [
      'O que você gostaria de resolver primeiro?',
      'Qual resultado faria uma parceria valer a pena?',
      'Existe um orçamento mensal para tecnologia e marketing?',
    ],
  },
];
