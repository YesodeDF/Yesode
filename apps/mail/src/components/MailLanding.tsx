import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowRight, Inbox, Mail, Menu, ShieldCheck, Users, X } from 'lucide-react';
import { beginLogin, mailErrorMessage } from '../api';
import { ThemeSelect } from '../theme';
import { OverlaySkeleton } from './MailSkeletons';

const RequestAccess = lazy(() => import('./AccessRequest').then(module => ({ default: module.AccessRequest })));

export function MailLanding({ reason, availability, onRetry }: {
  reason?: 'expired' | 'forbidden';
  availability?: string;
  onRetry: () => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const accessTrigger = useRef<HTMLButtonElement | null>(null);
  const [menu, setMenu] = useState(false);
  const [access, setAccess] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [error, setError] = useState('');

  function closeMenu(restore = true) {
    setMenu(false);
    if (restore) trigger.current?.focus();
  }

  useEffect(() => {
    if (!menu) return;
    function onEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenu(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [menu]);

  function openAccess(event: React.MouseEvent<HTMLButtonElement>) {
    accessTrigger.current = menu ? trigger.current : event.currentTarget;
    closeMenu(false);
    setAccess(true);
  }

  function closeAccess() {
    setAccess(false);
    requestAnimationFrame(() => accessTrigger.current?.focus());
  }

  async function login(event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    if (loggingIn) return;
    setLoggingIn(true);
    setError('');
    try { location.assign(await beginLogin()); }
    catch (cause) {
      setError(mailErrorMessage(cause, 'Não foi possível iniciar o login. Tente novamente.'));
      setLoggingIn(false);
    }
  }

  return <div className="landing">
    <header className="landing-nav public-header">
      <a href="#" className="landing-brand" aria-label="Yesode Mail, início">
        <span className="brand-mark brand-mark-sm" aria-hidden="true"><Mail size={18} /></span>
        <strong>Yesode Mail</strong>
      </a>
      <div className="public-actions">
        <a href="/api/auth/login" className="public-login" onClick={event => void login(event)}>Entrar</a>
        <button ref={trigger} type="button" className="icon-btn" aria-label={menu ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={menu} aria-controls="public-menu" onClick={() => menu ? closeMenu() : setMenu(true)}>
          {menu ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      {menu && <nav id="public-menu" className="public-menu" aria-label="Navegação principal">
        <a href="#recursos" onClick={() => closeMenu()}>Recursos</a>
        <a href="#seguranca" onClick={() => closeMenu()}>Segurança</a>
        <button type="button" onClick={openAccess}>Solicitar acesso</button>
        <ThemeSelect />
      </nav>}
    </header>
    <main className="landing-main">
      <section className="public-hero">
        <div>
          {reason && <p className="signed-out-notice" role="status">
            {reason === 'expired' ? 'Sua sessão expirou. Entre novamente.' : 'Você não tem acesso a esta caixa.'}
          </p>}
          {availability && <div className="signed-out-notice" role="alert">
            <p>{availability}</p>
            <button type="button" className="btn-link" onClick={onRetry}>Tentar novamente</button>
          </div>}
          <h1>Entre no seu e-mail corporativo</h1>
          <p>Leia, escreva e organize as mensagens da sua equipe com o seu próprio acesso Yesode.</p>
          <div className="public-hero-actions">
            <a href="/api/auth/login" className="btn-cta btn-lg" onClick={event => void login(event)}>
              {loggingIn ? 'Conectando…' : 'Entrar com Yesode Identity'} <ArrowRight size={19} />
            </a>
            <button type="button" className="btn-link" onClick={openAccess}>Solicitar acesso</button>
          </div>
          {error && <p className="field-error" role="alert">{error}</p>}
        </div>
      </section>
      <section id="recursos" className="public-section">
        <h2>O e-mail da sua equipe</h2>
        <div className="public-features">
          <article><Inbox size={22} /><h3>Mensagens organizadas</h3><p>Encontre mensagens carregadas por assunto ou remetente, retome rascunhos e organize suas pastas.</p></article>
          <article><Users size={22} /><h3>Caixas compartilhadas</h3><p>Cada pessoa usa a própria conta para acessar as caixas para as quais recebeu permissão.</p></article>
          <article id="seguranca"><ShieldCheck size={22} /><h3>Acesso protegido</h3><p>O acesso é por convite e exige verificação em duas etapas. Suas mensagens ficam disponíveis para quem tem permissão de leitura.</p></article>
        </div>
      </section>
    </main>
    <footer className="landing-footer"><strong>Yesode Mail</strong><span>Acesso por convite</span></footer>
    {access && <Suspense fallback={<OverlaySkeleton label="Abrindo formulário" onClose={closeAccess} />}>
      <RequestAccess onClose={closeAccess} />
    </Suspense>}
  </div>;
}
