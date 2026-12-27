import type { Message } from './mailbox';

const items = [
  [
    'Marina Costa',
    'marina',
    'Identidade visual da campanha',
    '10:42',
    'Bom dia, pessoal!\n\nFinalizamos a primeira seleção de imagens para a campanha de abril. A proposta é abrir a série com os retratos da equipe e reservar os bastidores para a segunda semana.\n\nPodemos revisar as legendas juntos na quinta, às 14h? Assim ainda teremos a sexta para os últimos ajustes.\n\nObrigada,\nMarina',
  ],
  [
    'Rafael Dias',
    'rafael',
    'Calendário editorial de abril',
    '09:18',
    'Organizei as próximas publicações por tema. Temos dois horários disponíveis para entrevistas.',
  ],
  [
    'Estúdio Norte',
    'norte',
    'Seleção de fotografias',
    '08:35',
    'Concluímos a revisão das imagens do encontro. Podemos agendar a seleção final?',
  ],
  [
    'Luísa Campos',
    'luisa',
    'Encontro de parceiros',
    'Ontem',
    'Confirmamos a sala para o encontro de sexta. A recepção começa às 9h.',
  ],
  [
    'Nina Oliveira',
    'nina',
    'Pauta para a próxima semana',
    'Ontem',
    'Separei três histórias para a newsletter da equipe. Vamos conversar?',
  ],
  [
    'Equipe Criativa',
    'equipe',
    'Revisão das peças sociais',
    'Seg.',
    'As versões em formato vertical já estão prontas para revisão.',
  ],
];
export const samples: Message[] = items.map(([name, id, subject, time, body], index) => ({
  name,
  id,
  subject,
  time,
  body,
  folder: 'inbox',
  address: id + '@example.invalid',
  unread: index === 1 || index === 2,
}));
