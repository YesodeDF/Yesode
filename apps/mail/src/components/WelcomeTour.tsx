import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Cookie,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';

export interface TourStep {
  target: 'folders' | 'compose' | 'search' | 'reader' | 'logout';
  title: string;
  description: string;
}

export const MAIL_TOUR_STEPS: TourStep[] = [
  {
    target: 'folders',
    title: '1. Pastas e organização',
    description:
      'Alterne entre Entrada, Enviados, Arquivo, Lixeira e Rascunhos para manter a caixa compartilhada organizada.',
  },
  {
    target: 'compose',
    title: '2. Nova mensagem e rascunhos',
    description:
      'Escreva novos e-mails com salvamento automático de rascunho no servidor e envio seguro pela fila transacional.',
  },
  {
    target: 'search',
    title: '3. Busca e filtros rápidos',
    description:
      'Pesquise por remetente ou assunto e filtre apenas mensagens não lidas com resposta instantânea.',
  },
  {
    target: 'reader',
    title: '4. Leitura e ações',
    description:
      'Selecione qualquer mensagem para ler, responder, arquivar ou mover para a lixeira em um clique.',
  },
  {
    target: 'logout',
    title: '5. Segurança e encerrar sessão',
    description:
      'Sua sessão usa cookies HttpOnly + MFA. Ao concluir, saia por aqui para revogar os tokens no Yesode Identity.',
  },
];

interface WelcomeModalProps {
  mailbox: string;
  email: string;
  onStartTour: () => void;
  onSkip: () => void;
}

export function WelcomeConsentModal({
  mailbox,
  email,
  onStartTour,
  onSkip,
}: WelcomeModalProps) {
  const [accepted, setAccepted] = useState(false);

  return (
    <div
      className="welcome-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-title"
    >
      <div className="welcome-modal">
        <div className="welcome-banner">
          <span className="brand-mark" aria-hidden="true">
            <Mail size={20} />
          </span>
          <div>
            <strong>Yesode Mail</strong>
            <span>{mailbox}</span>
          </div>
        </div>

        <div className="welcome-body">
          <h2 id="welcome-title">Bem-vindo ao Yesode Mail!</h2>
          <p className="welcome-lead">
            Olá, <strong>{email}</strong>. Seu acesso seguro à caixa compartilhada{' '}
            <strong>{mailbox}</strong> já está liberado e protegido pelo Yesode Identity.
          </p>

          <ul className="welcome-checklist">
            <li>
              <CheckCircle2 size={17} /> E-mail confirmado com segurança
            </li>
            <li>
              <ShieldCheck size={17} /> Autenticação em duas etapas (MFA) ativa
            </li>
            <li>
              <Mail size={17} /> Pronta para enviar, responder, arquivar e salvar rascunhos
            </li>
          </ul>

          <div className="consent-box">
            <div className="consent-title">
              <Cookie size={16} /> Cookies e privacidade
            </div>
            <p>
              Utilizamos exclusivamente cookies essenciais de sessão e proteção CSRF (HttpOnly e
              Secure). Não usamos anúncios nem rastreadores de terceiros.
            </p>
            <label className="consent-check">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              <span>Li e concordo com o uso de cookies essenciais e a política de privacidade.</span>
            </label>
          </div>

          <div className="welcome-actions">
            <button
              type="button"
              className="btn-outline"
              disabled={!accepted}
              onClick={onSkip}
            >
              Ir direto para a caixa
            </button>
            <button
              type="button"
              className="btn-cta"
              disabled={!accepted}
              onClick={onStartTour}
            >
              <Compass size={17} /> Iniciar tour
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface TourOverlayProps {
  stepIndex: number;
  onPrev: () => void;
  onNext: () => void;
  onFinish: () => void;
}

export function GuidedTourCard({ stepIndex, onPrev, onNext, onFinish }: TourOverlayProps) {
  const step = MAIL_TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === MAIL_TOUR_STEPS.length - 1;

  useEffect(() => {
    const selector = `[data-tour="${step.target}"]`;
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;
    el.setAttribute('data-tour-active', 'true');
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return () => {
      el.removeAttribute('data-tour-active');
    };
  }, [step.target]);

  return (
    <aside className="tour-card" role="dialog" aria-label="Tour guiado do Yesode Mail">
      <div className="tour-head">
        <span className="tour-step-pill">
          Passo {stepIndex + 1} de {MAIL_TOUR_STEPS.length}
        </span>
        <button type="button" className="icon-btn" aria-label="Fechar tour" onClick={onFinish}>
          <X size={16} />
        </button>
      </div>
      <h3>{step.title}</h3>
      <p>{step.description}</p>
      <div className="tour-progress" aria-hidden="true">
        {MAIL_TOUR_STEPS.map((item, idx) => (
          <span key={item.target} className={idx <= stepIndex ? 'done' : ''} />
        ))}
      </div>
      <div className="tour-actions">
        <button type="button" className="btn-link" onClick={onFinish}>
          Pular
        </button>
        <div className="tour-nav">
          {!isFirst && (
            <button type="button" className="btn-outline btn-sm" onClick={onPrev}>
              <ArrowLeft size={15} /> Anterior
            </button>
          )}
          {isLast ? (
            <button type="button" className="btn-cta btn-sm" onClick={onFinish}>
              Concluir tour
            </button>
          ) : (
            <button type="button" className="btn-cta btn-sm" onClick={onNext}>
              Próximo <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
