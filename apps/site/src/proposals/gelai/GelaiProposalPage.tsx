import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  ExternalLink,
  Users,
} from 'lucide-react';
import { SeoHead } from '@yesode/shared/seo-head';
import { BASE_URL } from '@yesode/shared/i18n/routes';
import { Container, Section } from '@/design-system';
import {
  GELAI_BELIEFS,
  GELAI_DISCOVERY_GROUPS,
  GELAI_HELP_FRONTS,
  GELAI_MEETING_AGENDA,
  GELAI_METHODOLOGY,
  GELAI_TEAM,
  GELAI_WHATSAPP_DISPLAY,
  GELAI_WHATSAPP_NUMBER,
} from './gelaiProposalData';
import './GelaiProposalPage.css';

export const GelaiProposalPage: React.FC = () => {
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [checkedQuestions, setCheckedQuestions] = useState<Record<string, boolean>>({});

  const toggleQuestion = (key: string) => {
    setCheckedQuestions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const totalQuestions = GELAI_DISCOVERY_GROUPS.reduce(
    (acc, g) => acc + g.questions.length,
    0
  );
  const answeredCount = Object.values(checkedQuestions).filter(Boolean).length;

  return (
    <div className="ys-gelai-page">
      <SeoHead
        title="YESODE × GELAÍ — Apresentação Institucional"
        description="Uma conversa sobre o futuro do seu negócio. Antes de propor qualquer tecnologia, queremos conhecer sua história, sua operação e seus objetivos."
        canonicalUrl={`${BASE_URL}/pt/proposta/gelai`}
        lang="pt"
        noindex={true}
      />

      {/* Hero */}
      <Section surface="default" className="ys-gelai-hero">
        <Container>
          <div className="ys-gelai-hero__inner">
            <span className="ys-gelai-eyebrow">YESODE × GELAÍ</span>
            <h1 className="ys-gelai-hero__title">
              Vamos construir o próximo capítulo do Gelaí.
            </h1>
            <p className="ys-gelai-hero__lead">
              Conhecer seu negócio, entender seus desafios e construir juntos soluções que
              acompanhem o crescimento da sua marca.
            </p>

            <div className="ys-gelai-hero__callout">
              <strong>Uma conversa sobre o futuro do seu negócio.</strong>
              <p>
                Antes de propor qualquer tecnologia, queremos conhecer sua história, sua operação
                e seus objetivos.
              </p>
            </div>

            <div className="ys-gelai-hero__actions">
              <a href="#quem-somos" className="ys-gelai-btn-primary">
                <span>Conhecer a Yesode</span>
                <ArrowRight size={16} aria-hidden="true" />
              </a>
              <a href="#como-trabalhamos" className="ys-gelai-btn-secondary">
                <span>Nossa metodologia</span>
              </a>
            </div>
          </div>
        </Container>
      </Section>

      {/* 01. Quem somos */}
      <Section surface="elevated" id="quem-somos" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-split">
            <div>
              <span className="ys-gelai-kicker">01 / QUEM SOMOS</span>
              <h2>Engenharia, clareza e parceria para negócios que querem crescer com estrutura.</h2>
            </div>
            <div className="ys-gelai-prose">
              <p>
                A <strong>Yesode</strong> nasceu para unir engenharia de software, automação e
                estratégia digital a serviço de resultados reais de negócio — sem vender soluções
                engessadas ou tecnologia que não conversa com a rotina da empresa.
              </p>
              <p>
                Trabalhamos diretamente com os fundadores e times responsáveis pela operação,
                construindo soluções sob medida que respeitam o momento, a capacidade e a
                velocidade de cada parceiro.
              </p>
            </div>
          </div>
        </Container>
      </Section>

      {/* 02. No que acreditamos */}
      <Section surface="default" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-section__head">
            <span className="ys-gelai-kicker">02 / NO QUE ACREDITAMOS</span>
            <h2>Tecnologia só tem valor quando resolve um problema real.</h2>
          </div>

          <div className="ys-gelai-grid-3">
            {GELAI_BELIEFS.map((belief, idx) => (
              <article key={belief.title} className="ys-gelai-card">
                <span className="ys-gelai-card__code">0{idx + 1}</span>
                <h3>{belief.title}</h3>
                <p>{belief.desc}</p>
              </article>
            ))}
          </div>
        </Container>
      </Section>

      {/* 03. Por que o Gelaí */}
      <Section surface="contrast" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-split is-dark">
            <div>
              <span className="ys-gelai-kicker">03 / POR QUE O GELAÍ</span>
              <h2>Tudo começou admirando o produto, antes mesmo de enxergar um projeto.</h2>
            </div>
            <div className="ys-gelai-prose is-dark">
              <p>
                Conhecemos o Gelaí primeiro como consumidores. O cuidado na apresentação, a
                qualidade do produto na garrafa e a força da marca na região chamaram atenção de
                forma natural.
              </p>
              <p>
                Hoje, não estamos aqui para dizer o que vocês precisam comprar. Estamos aqui para
                apresentar quem somos, entender onde o Gelaí quer chegar e descobrir se faz sentido
                caminharmos juntos nos próximos passos.
              </p>
            </div>
          </div>
        </Container>
      </Section>

      {/* 04. Onde podemos ajudar */}
      <Section surface="elevated" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-section__head">
            <span className="ys-gelai-kicker">04 / ONDE PODEMOS AJUDAR</span>
            <h2>Possibilidades de parceria — sem pacote obrigatório.</h2>
            <p>
              Cada frente abaixo existe como uma possibilidade independente. Só faz sentido
              avançar naquilo que realmente resolver um gargalo atual do Gelaí.
            </p>
          </div>

          <div className="ys-gelai-grid-2">
            {GELAI_HELP_FRONTS.map((front) => (
              <article key={front.code} className="ys-gelai-card is-canvas">
                <span className="ys-gelai-card__code">{front.code}</span>
                <h3>{front.title}</h3>
                <p>{front.desc}</p>
              </article>
            ))}
          </div>
        </Container>
      </Section>

      {/* 05. Como trabalhamos */}
      <Section surface="sand" id="como-trabalhamos" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-section__head">
            <span className="ys-gelai-kicker">05 / COMO TRABALHAMOS</span>
            <h2>Nossa metodologia em cinco etapas.</h2>
            <p>
              Escutar antes de propor. Construir apenas o que gera valor para o momento atual da
              operação.
            </p>
          </div>

          <div className="ys-gelai-method">
            {GELAI_METHODOLOGY.map((m) => (
              <article key={m.step} className="ys-gelai-method__step">
                <span className="ys-gelai-method__num">{m.step}</span>
                <h3>{m.title}</h3>
                <p>{m.desc}</p>
              </article>
            ))}
          </div>
        </Container>
      </Section>

      {/* 06. Quem estará ao seu lado */}
      <Section surface="default" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-section__head">
            <span className="ys-gelai-kicker">06 / QUEM ESTARÁ AO SEU LADO</span>
            <h2>Uma equipe multidisciplinar com responsabilidades claras.</h2>
          </div>

          <div className="ys-gelai-grid-3">
            {GELAI_TEAM.map((member) => (
              <article key={member.name} className="ys-gelai-team__card">
                <div className="ys-gelai-team__head">
                  <Users size={15} aria-hidden="true" />
                  <h3>{member.name}</h3>
                </div>
                <strong>{member.role}</strong>
                <p>{member.scope}</p>
              </article>
            ))}
          </div>
        </Container>
      </Section>

      {/* 07. Vamos conversar */}
      <Section surface="elevated" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-closing">
            <div>
              <span className="ys-gelai-closing__kicker">07 / VAMOS CONVERSAR</span>
              <h2>O próximo passo começa ouvindo a história de vocês.</h2>
              <p>
                Sem compromisso fechado e sem pressupor soluções. Se fizer sentido após a nossa
                conversa de descoberta, desenhamos juntos um caminho sob medida para o momento do
                Gelaí.
              </p>
            </div>
            <a
              href={`https://wa.me/${GELAI_WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noopener noreferrer"
              className="ys-gelai-btn-primary"
            >
              <span>Contato Gelaí {GELAI_WHATSAPP_DISPLAY}</span>
              <ExternalLink size={15} aria-hidden="true" />
            </a>
          </div>

          {/* Gaveta Discreta de Apoio para a Reunião (oculta por padrão) */}
          <div className="ys-gelai-discovery">
            <button
              type="button"
              className="ys-gelai-discovery__toggle"
              aria-expanded={discoveryOpen}
              onClick={() => setDiscoveryOpen((prev) => !prev)}
            >
              <span>
                <ClipboardList size={15} aria-hidden="true" /> Apoio da Reunião: Agenda (60 min) &
                Roteiro de Descoberta ({answeredCount}/{totalQuestions})
              </span>
              {discoveryOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {discoveryOpen && (
              <div className="ys-gelai-discovery__content">
                <div className="ys-gelai-agenda">
                  <h4>
                    <Clock size={14} aria-hidden="true" /> Estrutura sugerida (60 minutos)
                  </h4>
                  <div className="ys-gelai-agenda__grid">
                    {GELAI_MEETING_AGENDA.map((slot) => (
                      <div key={slot.topic} className="ys-gelai-agenda__item">
                        <strong>{slot.duration}</strong>
                        <span>{slot.topic}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ys-gelai-discovery__body">
                  {GELAI_DISCOVERY_GROUPS.map((grp) => (
                    <div key={grp.group} className="ys-gelai-discovery__group">
                      <h4>{grp.group}</h4>
                      <ul>
                        {grp.questions.map((q) => {
                          const key = `${grp.group}:${q}`;
                          const checked = !!checkedQuestions[key];
                          return (
                            <li key={key}>
                              <label>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleQuestion(key)}
                                />
                                <span className={checked ? 'is-checked' : ''}>{q}</span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Container>
      </Section>
    </div>
  );
};
