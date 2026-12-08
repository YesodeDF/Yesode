import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Compass, ExternalLink, Layers, Users } from 'lucide-react';
import { SeoHead } from '@yesode/shared/ui';
import { AuroraBackground, BlurText, ShinyText } from '@yesode/shared/reactbits';
import { LeadCaptureSection } from '@/leads/presentation/LeadCaptureSection.tsx';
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
    visionCards: Array<{ tag: string; title: string; desc: string }>;
    teamIntro: string;
    teamMembers: Array<{
      initials: string;
      name: string;
      role: string;
      focus: string;
      linkedin: string;
    }>;
    cultureCards: Array<{ tag: string; title: string; desc: string }>;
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
        tag: '01 · Propósito',
        title: 'Negócio antes de complexidade',
        desc: 'Cada decisão tecnológica precisa responder a um objetivo real de operação: reduzir gargalos, evitar retrabalho e dar previsibilidade à liderança.',
      },
      {
        tag: '02 · Governança',
        title: 'Transparência como padrão',
        desc: 'Operamos nossos próprios processos, entregas e acompanhamento no mesmo ecossistema que defendemos para nossos clientes.',
      },
      {
        tag: '03 · Independência',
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
        linkedin: 'https://www.linkedin.com/in/filipe-nogueira07/',
      },
      {
        initials: 'DR',
        name: 'Davi Ribeiro',
        role: 'Co-fundador · Estratégia, Operações & Negócios',
        focus:
          'Lidera o alinhamento com objetivos de negócio, estruturação comercial, governança de projetos e relacionamento com clientes.',
        linkedin: 'https://www.linkedin.com/in/davi-ferreira-ribeiro-a49135204/',
      },
    ],
    cultureCards: [
      {
        tag: '01 · Clareza',
        title: 'Diagnóstico honesto',
        desc: 'Antes de propor qualquer construção, mapeamos o cenário real, riscos e alternativas — inclusive quando a melhor decisão é simplificar.',
      },
      {
        tag: '02 · Cadência',
        title: 'Entregas visíveis',
        desc: 'Marcos claros, comunicação direta com quem decide e visibilidade contínua de progresso sem surpresas no fim do ciclo.',
      },
      {
        tag: '03 · Solidez',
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
        tag: '01 · Purpose',
        title: 'Business clarity before complexity',
        desc: 'Every technical choice must serve a concrete operational goal: remove bottlenecks, eliminate rework, and give leadership predictability.',
      },
      {
        tag: '02 · Governance',
        title: 'Transparency by default',
        desc: 'We run our own operations, delivery tracking, and client portal on the same governance principles we bring to client engagements.',
      },
      {
        tag: '03 · Ownership',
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
        linkedin: 'https://www.linkedin.com/in/filipe-nogueira07/',
      },
      {
        initials: 'DR',
        name: 'Davi Ribeiro',
        role: 'Co-founder · Strategy, Operations & Business',
        focus:
          'Leads business alignment, commercial structure, project governance, and long-term client partnerships.',
        linkedin: 'https://www.linkedin.com/in/davi-ferreira-ribeiro-a49135204/',
      },
    ],
    cultureCards: [
      {
        tag: '01 · Clarity',
        title: 'Honest diagnosis',
        desc: 'Before proposing any build, we map the real operational context, risks, and options — including when simplification is the smartest path.',
      },
      {
        tag: '02 · Cadence',
        title: 'Visible milestones',
        desc: 'Clear checkpoints, direct communication with decision-makers, and continuous visibility without end-of-cycle surprises.',
      },
      {
        tag: '03 · Reliability',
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
        tag: '01 · Propósito',
        title: 'Negocio antes que complejidad',
        desc: 'Cada decisión tecnológica debe responder a un objetivo operativo real: eliminar cuellos de botella, evitar retrabajos y dar previsibilidad.',
      },
      {
        tag: '02 · Gobernanza',
        title: 'Transparencia por defecto',
        desc: 'Operamos nuestros propios procesos y seguimiento de entregas bajo los mismos principios de gobernanza que ofrecemos a nuestros clientes.',
      },
      {
        tag: '03 · Independencia',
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
        linkedin: 'https://www.linkedin.com/in/filipe-nogueira07/',
      },
      {
        initials: 'DR',
        name: 'Davi Ribeiro',
        role: 'Cofundador · Estrategia, Operaciones y Negocios',
        focus:
          'Lidera la alineación con objetivos de negocio, estructura comercial, gobernanza de proyectos y relación con clientes.',
        linkedin: 'https://www.linkedin.com/in/davi-ferreira-ribeiro-a49135204/',
      },
    ],
    cultureCards: [
      {
        tag: '01 · Claridad',
        title: 'Diagnóstico honesto',
        desc: 'Antes de proponer cualquier desarrollo, mapeamos el escenario real, riesgos y alternativas — incluso cuando simplificar es la mejor decisión.',
      },
      {
        tag: '02 · Cadencia',
        title: 'Entregas visibles',
        desc: 'Hitos claros, comunicación directa con quienes deciden y visibilidad continua sin sorpresas al final del ciclo.',
      },
      {
        tag: '03 · Solidez',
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
    <div className="ys-strategic-page">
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

      <div className="container">
        <nav className="ys-strategic-breadcrumb" aria-label="Breadcrumb">
          <Link to={`/${lang}`}>
            <ArrowLeft size={14} />
            <span>{copy.homeLabel}</span>
          </Link>
          <span>/</span>
          <span className="ys-breadcrumb-current">{copy.eyebrow}</span>
        </nav>

        <AuroraBackground>
          <header className="ys-strategic-hero">
            <div className="ys-strategic-badge">
              <Users size={14} />
              <ShinyText>{copy.eyebrow}</ShinyText>
            </div>
            <h1 className="ys-strategic-title">
              <BlurText text={copy.h1} />
            </h1>
            <p className="ys-strategic-subtitle">{copy.subtitle}</p>

            <div className="ys-about-tabs" role="tablist" aria-label={copy.eyebrow}>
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
                    className={`ys-about-tab ${selected ? 'is-active' : ''}`}
                  >
                    <Icon size={16} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </header>
        </AuroraBackground>

        <section className="ys-strategic-section">
          {activeTab === 'vision' && (
            <div className="ys-about-grid-3">
              {copy.visionCards.map((card) => (
                <article key={card.title} className="ys-service-card">
                  <span className="ys-service-tag">{card.tag}</span>
                  <h2 className="ys-service-title">{card.title}</h2>
                  <p className="ys-service-desc">{card.desc}</p>
                </article>
              ))}
            </div>
          )}

          {activeTab === 'team' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <p className="ys-strategic-subtitle" style={{ margin: 0 }}>
                {copy.teamIntro}
              </p>
              <div className="ys-services-grid">
                {copy.teamMembers.map((member) => (
                  <article key={member.name} className="ys-service-card">
                    <div className="ys-about-member-head">
                      <div className="ys-about-avatar" aria-hidden="true">
                        {member.initials}
                      </div>
                      <div>
                        <h2 className="ys-service-title">{member.name}</h2>
                        <div className="ys-about-role">{member.role}</div>
                      </div>
                    </div>
                    <p className="ys-service-desc">{member.focus}</p>
                    <a
                      href={member.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="ys-about-social-link"
                    >
                      <span>LinkedIn</span>
                      <ExternalLink size={13} />
                    </a>
                  </article>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'culture' && (
            <div className="ys-about-grid-3">
              {copy.cultureCards.map((card) => (
                <article key={card.title} className="ys-service-card">
                  <span className="ys-service-tag">{card.tag}</span>
                  <h2 className="ys-service-title">{card.title}</h2>
                  <p className="ys-service-desc">{card.desc}</p>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="ys-strategic-section">
          <div className="ys-about-cta">
            <div>
              <h2>{copy.ctaTitle}</h2>
              <p>{copy.ctaDesc}</p>
            </div>
            <Link to={`/${lang}#contact`} className="ys-strategic-btn-primary">
              <span>{copy.ctaBtn}</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      </div>

      <LeadCaptureSection />
    </div>
  );
};
