import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  ExternalLink,
  Layers,
  MessageSquare,
  ShoppingBag,
  Sparkles,
  Users,
} from 'lucide-react';
import { SeoHead } from '@yesode/shared/seo-head';
import { BASE_URL } from '@yesode/shared/i18n/routes';
import { Container, Section } from '@/design-system';
import {
  GELAI_COMMERCIAL_MODELS,
  GELAI_DIAGNOSIS,
  GELAI_DISCOVERY_GROUPS,
  GELAI_INITIAL_OPS_ORDERS,
  GELAI_JOURNEY,
  GELAI_PHASES,
  GELAI_PILLARS,
  GELAI_TEAM,
  GELAI_WHATSAPP_DISPLAY,
  GELAI_WHATSAPP_NUMBER,
  type GelaiOpsOrder,
} from './gelaiProposalData';
import { GelaiStoreDemo } from './components/GelaiStoreDemo';
import { GelaiWhatsAppDemo } from './components/GelaiWhatsAppDemo';
import { GelaiOpsDemo } from './components/GelaiOpsDemo';
import './GelaiProposalPage.css';

type DemoTab = 'store' | 'whatsapp' | 'ops';

const NEXT_STATUS: Record<GelaiOpsOrder['status'], GelaiOpsOrder['status']> = {
  recebido: 'preparo',
  preparo: 'entrega',
  entrega: 'concluido',
  concluido: 'concluido',
};

export const GelaiProposalPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<DemoTab>('store');
  const [opsOrders, setOpsOrders] = useState<GelaiOpsOrder[]>(GELAI_INITIAL_OPS_ORDERS);
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [checkedQuestions, setCheckedQuestions] = useState<Record<string, boolean>>({});

  const handleOrderCreated = (order: GelaiOpsOrder) => {
    setOpsOrders((prev) => [order, ...prev]);
  };

  const handleAdvanceOrder = (orderId: string) => {
    setOpsOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: NEXT_STATUS[o.status] } : o))
    );
  };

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
        title="YESODE × GELAÍ — Proposta & Demo Interativa"
        description="Proposta personalizada de transformação digital, automação comercial e vitrine mobile-first para o Gelaí — Açaí na Garrafa."
        canonicalUrl={`${BASE_URL}/pt/proposta/gelai`}
        lang="pt"
        noindex={true}
      />

      {/* 1. Hero Editorial */}
      <Section surface="default" className="ys-gelai-hero">
        <Container>
          <div className="ys-gelai-hero__inner">
            <span className="ys-gelai-eyebrow">
              PROPOSTA DE PARCERIA · HORTOLÂNDIA E REGIÃO
            </span>
            <h1 className="ys-gelai-hero__title">
              YESODE × GELAÍ
              <span>Transformação Digital e Crescimento Comercial</span>
            </h1>
            <p className="ys-gelai-hero__lead">
              Uma parceria desenhada para estruturar, automatizar e expandir a operação do{' '}
              <strong>Gelaí — Açaí na Garrafa</strong>, respeitando o momento do negócio,
              o orçamento e a capacidade de produção, etapa por etapa.
            </p>
            <div className="ys-gelai-hero__actions">
              <a href="#demo-interativo" className="ys-gelai-btn-primary">
                <span>Testar Demo Interativo</span>
                <ArrowRight size={16} aria-hidden="true" />
              </a>
              <a href="#plano-etapas" className="ys-gelai-btn-secondary">
                <span>Ver Plano por Etapas</span>
              </a>
            </div>
          </div>

          <div className="ys-gelai-pillars">
            {GELAI_PILLARS.map((pillar) => (
              <article key={pillar.code} className="ys-gelai-pillar">
                <span className="ys-gelai-pillar__code">{pillar.code}</span>
                <h2>{pillar.title}</h2>
                <p>{pillar.desc}</p>
              </article>
            ))}
          </div>
        </Container>
      </Section>

      {/* 2. Diagnóstico Inicial */}
      <Section surface="elevated" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-section__head">
            <span className="ys-gelai-kicker">01 / DIAGNÓSTICO INICIAL</span>
            <h2>O Gelaí não precisa começar do zero.</h2>
            <p>
              Vocês já construíram produto, marca e audiência real no <code>@gelai.oficiall</code>.
              O próximo passo é transformar esse interesse em pedidos organizados e recorrência.
            </p>
          </div>

          <div className="ys-gelai-diagnosis">
            <div className="ys-gelai-diagnosis__col">
              <h3>Pontos fortes já consolidados</h3>
              <ul>
                {GELAI_DIAGNOSIS.strengths.map((item) => (
                  <li key={item}>
                    <Check size={15} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="ys-gelai-diagnosis__col is-opportunity">
              <h3>Oportunidades a destravar</h3>
              <ul>
                {GELAI_DIAGNOSIS.opportunities.map((item) => (
                  <li key={item}>
                    <Sparkles size={15} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Container>
      </Section>

      {/* 3. Jornada Digital */}
      <Section surface="contrast" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-section__head is-dark">
            <span className="ys-gelai-kicker">02 / A JORNADA INTEGRADA</span>
            <h2>Como as cinco frentes trabalham juntas.</h2>
          </div>

          <div className="ys-gelai-journey">
            {GELAI_JOURNEY.map((node) => (
              <div key={node.step} className="ys-gelai-journey__step">
                <span className="ys-gelai-journey__num">{node.step}</span>
                <h3>{node.title}</h3>
                <p>{node.desc}</p>
              </div>
            ))}
          </div>
        </Container>
      </Section>

      {/* 4. Demo Interativo */}
      <Section surface="default" id="demo-interativo" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-demo-header">
            <div>
              <span className="ys-gelai-kicker">03 / PROTÓTIPO INTERATIVO</span>
              <h2>Como a operação do Gelaí pode funcionar na prática.</h2>
              <p>
                Navegue pelas três visões abaixo para testar a experiência do cliente no celular,
                o atendimento automatizado e o painel interno da equipe.
              </p>
            </div>
            <span className="ys-gelai-demo-badge">
              Protótipo ilustrativo · Dados simulados
            </span>
          </div>

          <div className="ys-gelai-tabs" role="tablist" aria-label="Demonstrações Gelaí">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'store'}
              className={`ys-gelai-tab ${activeTab === 'store' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('store')}
            >
              <ShoppingBag size={16} aria-hidden="true" />
              <span>1. Loja Digital Mobile-First</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'whatsapp'}
              className={`ys-gelai-tab ${activeTab === 'whatsapp' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('whatsapp')}
            >
              <MessageSquare size={16} aria-hidden="true" />
              <span>2. WhatsApp Inteligente</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ops'}
              className={`ys-gelai-tab ${activeTab === 'ops' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('ops')}
            >
              <BarChart3 size={16} aria-hidden="true" />
              <span>3. Painel de Gestão ({opsOrders.length})</span>
            </button>
          </div>

          <div className="ys-gelai-demo-stage">
            {activeTab === 'store' && <GelaiStoreDemo onOrderCreated={handleOrderCreated} />}
            {activeTab === 'whatsapp' && <GelaiWhatsAppDemo />}
            {activeTab === 'ops' && (
              <GelaiOpsDemo orders={opsOrders} onAdvanceOrder={handleAdvanceOrder} />
            )}
          </div>
        </Container>
      </Section>

      {/* 5. Plano por Etapas */}
      <Section surface="sand" id="plano-etapas" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-section__head">
            <span className="ys-gelai-kicker">04 / EVOLUÇÃO POR ETAPAS</span>
            <h2>Cada etapa resolve um gargalo real — sem precisar contratar tudo de uma vez.</h2>
            <p>
              A ordem abaixo é uma referência inicial e será ajustada conforme a maior prioridade
              identificada na conversa de descoberta.
            </p>
          </div>

          <div className="ys-gelai-phases">
            {GELAI_PHASES.map((phase) => (
              <article key={phase.code} className="ys-gelai-phase">
                <div className="ys-gelai-phase__meta">
                  <span className="ys-gelai-phase__code">
                    <Layers size={13} aria-hidden="true" /> {phase.code}
                  </span>
                  <h3>{phase.title}</h3>
                  <p className="ys-gelai-phase__sub">{phase.subtitle}</p>
                </div>
                <div className="ys-gelai-phase__body">
                  <p className="ys-gelai-phase__obj">
                    <strong>Objetivo:</strong> {phase.objective}
                  </p>
                  <ul>
                    {phase.deliverables.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </Container>
      </Section>

      {/* 6. Equipe Multidisciplinar & Modelo Comercial */}
      <Section surface="elevated" className="ys-gelai-section">
        <Container>
          <div className="ys-gelai-section__head">
            <span className="ys-gelai-kicker">05 / RESPONSABILIDADES & CONTRATAÇÃO</span>
            <h2>Equipe multidisciplinar com papéis claros.</h2>
          </div>

          <div className="ys-gelai-team">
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

          <div className="ys-gelai-commercial">
            {GELAI_COMMERCIAL_MODELS.map((m) => (
              <div key={m.modality} className="ys-gelai-commercial__item">
                <span>{m.billing}</span>
                <h4>{m.modality}</h4>
                <p>{m.desc}</p>
              </div>
            ))}
          </div>

          <div className="ys-gelai-closing">
            <div>
              <h3>Próximo passo sugerido</h3>
              <p>
                Alinhar os principais gargalos da operação hoje e definir qual etapa gera retorno
                mais rápido para o Gelaí antes de fechar qualquer orçamento.
              </p>
            </div>
            <a
              href={`https://wa.me/${GELAI_WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noopener noreferrer"
              className="ys-gelai-btn-primary"
            >
              <span>WhatsApp Gelaí {GELAI_WHATSAPP_DISPLAY}</span>
              <ExternalLink size={15} aria-hidden="true" />
            </a>
          </div>

          {/* 7. Gaveta Discreta de Descoberta (Opcional para a reunião) */}
          <div className="ys-gelai-discovery">
            <button
              type="button"
              className="ys-gelai-discovery__toggle"
              aria-expanded={discoveryOpen}
              onClick={() => setDiscoveryOpen((prev) => !prev)}
            >
              <span>
                <ClipboardList size={15} aria-hidden="true" /> Roteiro de Descoberta da Reunião (
                {answeredCount}/{totalQuestions})
              </span>
              {discoveryOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {discoveryOpen && (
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
            )}
          </div>
        </Container>
      </Section>
    </div>
  );
};
