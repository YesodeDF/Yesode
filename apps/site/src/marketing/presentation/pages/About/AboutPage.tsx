import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Compass, Layers, Users } from 'lucide-react';
import { SeoHead } from '@yesode/shared/ui';
import {
  BASE_URL,
  getLocaleCode,
  getStrategicAlternates,
  getStrategicPath,
  normalizeLang,
  type SupportedLang,
} from '@yesode/shared/i18n/routes';
import '../StrategicPages.scss';

type AboutTab = 'vision' | 'team' | 'culture';

const ABOUT_COPY: Record<
  SupportedLang,
  {
    seoTitle: string;
    seoDesc: string;
    eyebrow: string;
    h1: string;
    subtitle: string;
    tabs: Record<AboutTab, string>;
    visionCards: Array<{ title: string; desc: string }>;
    teamIntro: string;
    teamMembers: Array<{ initials: string; name: string; role: string; focus: string }>;
    cultureCards: Array<{ title: string; desc: string }>;
    ctaTitle: string;
    ctaDesc: string;
    ctaBtn: string;
    homeLabel: string;
  }
> = {
  pt: {
    seoTitle: 'Sobre a Yesode — Visão, Time e Propósito',
    seoDesc:
      'Conheça a visão da Yesode, a liderança de Filipe Nogueira e Davi Ribeiro e como estruturamos tecnologia para gerar previsibilidade ao negócio.',
    eyebrow: 'Sobre a Yesode',
    h1: 'Tecnologia orientada a negócio, transparência e responsabilidade.',
    subtitle:
      'Acreditamos que software corporativo não deve ser uma caixa-preta. Construímos sistemas que pertencem ao cliente, com governança clara do primeiro diagnóstico à operação contínua.',
    tabs: {
      vision: 'Nossa Visão',
      team: 'Nosso Time',
      culture: 'Como Trabalhamos',
    },
    visionCards: [
      {
        title: 'Negócio antes de complexidade',
        desc: 'Cada decisão tecnológica precisa responder a um objetivo real de operação: reduzir gargalos, evitar retrabalho e dar previsibilidade à liderança.',
      },
      {
        title: 'Transparência como padrão',
        desc: 'Operamos nossos próprios processos, entregas e acompanhamento no mesmo ecossistema que defendemos para nossos clientes.',
      },
      {
        title: 'Autonomia de longo prazo',
        desc: 'Não criamos dependência artificial. Documentamos decisões, estruturamos bases limpas e preparamos o terreno para a evolução do negócio.',
      },
    ],
    teamIntro:
      'Liderança direta e presente em todas as frentes — da estratégia de produto à execução e acompanhamento com o cliente.',
    teamMembers: [
      {
        initials: 'FN',
        name: 'Filipe Nogueira',
        role: 'Co-fundador · Arquitetura, Produto & Engenharia',
        focus:
          'Atua diretamente na definição de arquitetura de sistemas, modernização de plataformas e condução técnica das entregas.',
      },
      {
        initials: 'DR',
        name: 'Davi Ribeiro',
        role: 'Co-fundador · Estratégia, Operações & Negócios',
        focus:
          'Lidera o alinhamento com objetivos de negócio, estruturação comercial, governança de projetos e relacionamento com clientes.',
      },
    ],
    cultureCards: [
      {
        title: 'Diagnóstico honesto',
        desc: 'Antes de propor qualquer construção, mapeamos o cenário real, riscos e alternativas — inclusive quando a melhor decisão é simplificar.',
      },
      {
        title: 'Entregas visíveis',
        desc: 'Marcos claros, comunicação direta com quem decide e visibilidade contínua de progresso sem surpresas no fim do ciclo.',
      },
      {
        title: 'Qualidade sustentável',
        desc: 'Preferimos soluções sólidas, fáceis de manter e escaláveis no ritmo da empresa em vez de atalhos que cobram juros depois.',
      },
    ],
    ctaTitle: 'Quer conversar sobre o momento da sua operação?',
    ctaDesc: 'Fale diretamente com a liderança da Yesode para avaliar caminhos com clareza.',
    ctaBtn: 'Agendar conversa',
    homeLabel: 'Início',
  },
  en: {
    seoTitle: 'About Yesode — Vision, Team & Purpose',
    seoDesc:
      "Meet Yesode's vision, leadership by Filipe Nogueira and Davi Ribeiro, and how we align technology with predictable business outcomes.",
    eyebrow: 'About Yesode',
    h1: 'Business-aligned technology, transparency, and accountability.',
    subtitle:
      'We believe enterprise software should never be a black box. We build systems owned by your business, with clear governance from discovery to ongoing operation.',
    tabs: {
      vision: 'Our Vision',
      team: 'Our Team',
      culture: 'How We Work',
    },
    visionCards: [
      {
        title: 'Business clarity before complexity',
        desc: 'Every technical choice must serve a concrete operational goal: remove bottlenecks, eliminate rework, and give leadership predictability.',
      },
      {
        title: 'Transparency by default',
        desc: 'We run our own operations, delivery tracking, and client portal on the same governance principles we bring to client engagements.',
      },
      {
        title: 'Long-term ownership',
        desc: 'No artificial lock-in. We document decisions, keep foundations clean, and enable your business to evolve independently.',
      },
    ],
    teamIntro:
      'Direct, senior leadership involved across every engagement — from business alignment to delivery.',
    teamMembers: [
      {
        initials: 'FN',
        name: 'Filipe Nogueira',
        role: 'Co-founder · Architecture, Product & Engineering',
        focus:
          'Leads system architecture, platform modernization, and hands-on technical execution across client deliveries.',
      },
      {
        initials: 'DR',
        name: 'Davi Ribeiro',
        role: 'Co-founder · Strategy, Operations & Business',
        focus:
          'Leads business alignment, commercial structure, project governance, and long-term client partnerships.',
      },
    ],
    cultureCards: [
      {
        title: 'Honest diagnosis',
        desc: 'Before proposing any build, we map the real operational context, risks, and options — including when simplification is the smartest path.',
      },
      {
        title: 'Visible milestones',
        desc: 'Clear checkpoints, direct communication with decision-makers, and continuous visibility without end-of-cycle surprises.',
      },
      {
        title: 'Sustainable quality',
        desc: 'We favor dependable, maintainable solutions that scale at your company’s pace over shortcuts that create future debt.',
      },
    ],
    ctaTitle: 'Want to discuss where your operation stands today?',
    ctaDesc: 'Talk directly with Yesode leadership to evaluate practical next steps.',
    ctaBtn: 'Book a conversation',
    homeLabel: 'Home',
  },
  es: {
    seoTitle: 'Sobre Yesode — Visión, Equipo y Propósito',
    seoDesc:
      'Conoce la visión de Yesode, el liderazgo de Filipe Nogueira y Davi Ribeiro y cómo alineamos tecnología con resultados previsibles de negocio.',
    eyebrow: 'Sobre Yesode',
    h1: 'Tecnología orientada al negocio, transparencia y responsabilidad.',
    subtitle:
      'Creemos que el software corporativo no debe ser una caja negra. Construimos sistemas que pertenecen al cliente, con gobernanza clara desde el diagnóstico hasta la operación.',
    tabs: {
      vision: 'Nuestra Visión',
      team: 'Nuestro Equipo',
      culture: 'Cómo Trabajamos',
    },
    visionCards: [
      {
        title: 'Negocio antes que complejidad',
        desc: 'Cada decisión tecnológica debe responder a un objetivo operativo real: eliminar cuellos de botella, evitar retrabajos y dar previsibilidad.',
      },
      {
        title: 'Transparencia por defecto',
        desc: 'Operamos nuestros propios procesos y seguimiento de entregas bajo los mismos principios de gobernanza que ofrecemos a nuestros clientes.',
      },
      {
        title: 'Autonomía a largo plazo',
        desc: 'Sin dependencias artificiales. Documentamos decisiones, mantenemos bases limpias y preparamos el camino para crecer.',
      },
    ],
    teamIntro:
      'Liderazgo directo y presente en cada frente — desde la estrategia de negocio hasta la entrega.',
    teamMembers: [
      {
        initials: 'FN',
        name: 'Filipe Nogueira',
        role: 'Cofundador · Arquitectura, Producto e Ingeniería',
        focus:
          'Lidera la arquitectura de sistemas, modernización de plataformas y ejecución técnica de las entregas.',
      },
      {
        initials: 'DR',
        name: 'Davi Ribeiro',
        role: 'Cofundador · Estrategia, Operaciones y Negocios',
        focus:
          'Lidera la alineación con objetivos de negocio, estructura comercial, gobernanza de proyectos y relación con clientes.',
      },
    ],
    cultureCards: [
      {
        title: 'Diagnóstico honesto',
        desc: 'Antes de proponer cualquier desarrollo, mapeamos el escenario real, riesgos y alternativas — incluso cuando simplificar es la mejor decisión.',
      },
      {
        title: 'Entregas visibles',
        desc: 'Hitos claros, comunicación directa con quienes deciden y visibilidad continua sin sorpresas al final del ciclo.',
      },
      {
        title: 'Calidad sostenible',
        desc: 'Preferimos soluciones sólidas, fáciles de mantener y escalables al ritmo de la empresa frente a atajos con deuda futura.',
      },
    ],
    ctaTitle: '¿Quieres conversar sobre el momento actual de tu operación?',
    ctaDesc: 'Habla directamente con el liderazgo de Yesode para evaluar próximos pasos.',
    ctaBtn: 'Agendar conversación',
    homeLabel: 'Inicio',
  },
};

export const AboutPage: React.FC = () => {
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const copy = ABOUT_COPY[lang];
  const [activeTab, setActiveTab] = useState<AboutTab>('vision');
  const canonical = `${BASE_URL}${getStrategicPath(lang, 'about')}`;

  return (
    <>
      <SeoHead
        title={copy.seoTitle}
        description={copy.seoDesc}
        canonicalUrl={canonical}
        locale={getLocaleCode(lang)}
        lang={lang}
        alternates={getStrategicAlternates('about')}
        jsonLd={[
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: copy.homeLabel, item: `${BASE_URL}/${lang}` },
              { '@type': 'ListItem', position: 2, name: copy.eyebrow, item: canonical },
            ],
          },
        ]}
      />

      <div className="ys-strategic-page">
        <section className="ys-strategic-hero">
          <div className="container">
            <span className="ys-eyebrow">{copy.eyebrow}</span>
            <h1>{copy.h1}</h1>
            <p className="ys-lead">{copy.subtitle}</p>

            <div
              role="tablist"
              aria-label={copy.eyebrow}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.6rem',
                marginTop: '2rem',
              }}
            >
              {(
                [
                  ['vision', copy.tabs.vision, Compass],
                  ['team', copy.tabs.team, Users],
                  ['culture', copy.tabs.culture, Layers],
                ] as const
              ).map(([key, label, Icon]) => {
                const selected = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(key)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.65rem 1.15rem',
                      borderRadius: '999px',
                      border: selected
                        ? '1px solid var(--primary)'
                        : '1px solid var(--border-strong)',
                      background: selected ? 'rgba(196, 169, 98, 0.14)' : 'transparent',
                      color: selected ? 'var(--headings)' : 'var(--text-muted)',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <Icon size={16} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="ys-strategic-section">
          <div className="container">
            {activeTab === 'vision' && (
              <div className="ys-strategic-grid">
                {copy.visionCards.map((card) => (
                  <article key={card.title} className="ys-strategic-card">
                    <h3>{card.title}</h3>
                    <p>{card.desc}</p>
                  </article>
                ))}
              </div>
            )}

            {activeTab === 'team' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <p style={{ color: 'var(--text-muted)', maxWidth: '680px', margin: 0, fontSize: '1.02rem', lineHeight: 1.65 }}>
                  {copy.teamIntro}
                </p>
                <div className="ys-strategic-grid">
                  {copy.teamMembers.map((member) => (
                    <article
                      key={member.name}
                      className="ys-strategic-card"
                      style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
                        <div
                          aria-hidden="true"
                          style={{
                            width: '52px',
                            height: '52px',
                            borderRadius: '14px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: '1rem',
                            letterSpacing: '0.04em',
                            color: 'var(--headings)',
                            background: 'rgba(196, 169, 98, 0.14)',
                            border: '1px solid rgba(196, 169, 98, 0.35)',
                            flexShrink: 0,
                          }}
                        >
                          {member.initials}
                        </div>
                        <div>
                          <h3 style={{ margin: 0 }}>{member.name}</h3>
                          <div style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 600, marginTop: '0.15rem' }}>
                            {member.role}
                          </div>
                        </div>
                      </div>
                      <p style={{ margin: 0 }}>{member.focus}</p>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'culture' && (
              <div className="ys-strategic-grid">
                {copy.cultureCards.map((card) => (
                  <article key={card.title} className="ys-strategic-card">
                    <h3>{card.title}</h3>
                    <p>{card.desc}</p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="ys-strategic-section">
          <div className="container">
            <div className="ys-strategic-cta-box">
              <h2>{copy.ctaTitle}</h2>
              <p>{copy.ctaDesc}</p>
              <Link
                to={`/${lang}#contact`}
                className="ys-btn-primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  textDecoration: 'none',
                  padding: '0.8rem 1.4rem',
                  borderRadius: '10px',
                  fontWeight: 600,
                }}
              >
                <span>{copy.ctaBtn}</span>
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
};
