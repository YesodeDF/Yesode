export interface GelaiHelpFront {
  code: string;
  title: string;
  desc: string;
}

export interface GelaiMethodStep {
  step: string;
  title: string;
  desc: string;
}

export interface GelaiTeamMember {
  name: string;
  role: string;
  scope: string;
}

export interface GelaiMeetingSlot {
  duration: string;
  topic: string;
}

export const GELAI_WHATSAPP_NUMBER = '5519992972817';
export const GELAI_WHATSAPP_DISPLAY = '(19) 99297-2817';

export const GELAI_BELIEFS = [
  {
    title: 'Tecnologia precisa resolver problemas reais',
    desc: 'Não acreditamos em implementar sistemas complexos ou automações por moda. Cada ferramenta precisa responder a uma necessidade concreta do negócio.',
  },
  {
    title: 'Cada empresa possui o seu próprio momento',
    desc: 'Não existe pacote único nem obrigação de contratar tudo de uma vez. Começar pequeno faz todo sentido quando o passo é bem direcionado.',
  },
  {
    title: 'Parceria antes de fornecimento',
    desc: 'Nosso papel não é entregar código e desaparecer. É construir uma base limpa, acompanhar os resultados e evoluir junto com o crescimento da marca.',
  },
];

export const GELAI_HELP_FRONTS: GelaiHelpFront[] = [
  {
    code: '01',
    title: 'Fortalecer a marca',
    desc: 'Estratégia digital, comunicação, conteúdo e relacionamento consistente com os clientes.',
  },
  {
    code: '02',
    title: 'Criar novas oportunidades de venda',
    desc: 'Experiências digitais, canais próprios de comercialização e estratégias de fidelização.',
  },
  {
    code: '03',
    title: 'Simplificar a operação',
    desc: 'Automações, organização de pedidos e redução de atividades repetitivas no dia a dia.',
  },
  {
    code: '04',
    title: 'Preparar o negócio para crescer',
    desc: 'Sistemas, integrações e inteligência comercial estruturados conforme a necessidade real da empresa.',
  },
];

export const GELAI_METHODOLOGY: GelaiMethodStep[] = [
  {
    step: '01',
    title: 'Escutar',
    desc: 'Conhecer a história, os desafios e os objetivos do empreendedor.',
  },
  {
    step: '02',
    title: 'Diagnosticar',
    desc: 'Identificar oportunidades e aquilo que realmente precisa melhorar.',
  },
  {
    step: '03',
    title: 'Priorizar',
    desc: 'Encontrar a solução que gera mais valor para o momento atual.',
  },
  {
    step: '04',
    title: 'Construir',
    desc: 'Desenvolver e implementar a solução com responsabilidade.',
  },
  {
    step: '05',
    title: 'Evoluir',
    desc: 'Acompanhar os resultados e crescer junto com o negócio.',
  },
];

export const GELAI_TEAM: GelaiTeamMember[] = [
  {
    name: 'Filipe Nogueira',
    role: 'Engenharia, Arquitetura & Estratégia Tecnológica',
    scope: 'Diagnóstico técnico, arquitetura de sistemas e decisões estruturais para sustentar o crescimento.',
  },
  {
    name: 'Davi Ribeiro',
    role: 'Desenvolvimento, Automação & Integrações',
    scope: 'Implementação de plataformas digitais, fluxos automatizados e integrações operacionais.',
  },
  {
    name: 'Beatriz Faustino',
    role: 'Estratégia Digital, Conteúdo & Mídias Sociais',
    scope: 'Posicionamento, planejamento editorial, comunicação visual e relacionamento com a audiência.',
  },
];

export const GELAI_MEETING_AGENDA: GelaiMeetingSlot[] = [
  { duration: '5 min', topic: 'Apresentação pessoal' },
  { duration: '10 min', topic: 'História, propósito e capacidades da Yesode' },
  { duration: '5 min', topic: 'Por que nos interessamos pelo Gelaí' },
  { duration: '25 min', topic: 'Escutar e conhecer o negócio' },
  { duration: '10 min', topic: 'Explorar possibilidades juntos' },
  { duration: '5 min', topic: 'Alinhar os próximos passos' },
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
