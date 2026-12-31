import { useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { submitAccessRequest } from '../api';

export function MailLanding() {
  const modalRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState('');

  function openAccessModal() {
    setSubmitted(false);
    setFormError('');
    modalRef.current?.showModal();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    if (name.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Informe seu nome completo e um e-mail válido.');
      return;
    }
    setSubmitting(true);
    try {
      await submitAccessRequest({
        name: name.trim(),
        email: email.trim(),
        companyName: companyName.trim() || undefined,
        message: message.trim() || undefined,
        website,
      });
      setSubmitted(true);
      setName('');
      setEmail('');
      setCompanyName('');
      setMessage('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'rate_limited') {
        setFormError('Muitas solicitações em pouco tempo. Aguarde um minuto e tente novamente.');
      } else if (msg === 'access_request_not_configured') {
        setFormError('O envio automático de solicitações está temporariamente indisponível.');
      } else {
        setFormError('Não foi possível enviar sua solicitação agora. Tente novamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="landing-brand">
          <span className="brand-mark" aria-hidden="true">
            <Mail size={20} />
          </span>
          <strong>Yesode</strong>
          <span className="brand-sub">Mail</span>
        </div>
        <nav className="landing-links" aria-label="Navegação principal">
          <a href="#recursos">Recursos</a>
          <a href="#seguranca">Segurança</a>
          <button type="button" className="btn-ghost-dark" onClick={openAccessModal}>
            Solicitar acesso
          </button>
          <a href="/api/auth/login" className="btn-cta">
            Entrar com Yesode Identity
          </a>
        </nav>
      </header>

      <main className="landing-main">
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-badge">
              <Lock size={14} /> Acesso privado por convite
            </span>
            <h1>O e-mail corporativo seguro que a sua equipe precisa</h1>
            <p className="hero-lead">
              Comunicação profissional com identidade própria, MFA obrigatório e caixas compartilhadas
              como <strong>social@yesode.com</strong> — sem anúncios, sem rastreadores e sem
              compartilhar senhas.
            </p>
            <div className="hero-actions">
              <a href="/api/auth/login" className="btn-cta btn-lg">
                Entrar com Yesode Identity <ArrowRight size={18} />
              </a>
              <button type="button" className="btn-outline btn-lg" onClick={openAccessModal}>
                Solicitar acesso
              </button>
            </div>
            <p className="hero-note">
              A criação de contas é controlada pela equipe Yesode. Peça seu convite para receber o
              contato pelo Console.
            </p>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <div className="mock-window">
              <div className="mock-bar">
                <span className="dot dot-1" />
                <span className="dot dot-2" />
                <span className="dot dot-3" />
                <span className="mock-title">social@yesode.com</span>
              </div>
              <div className="mock-body">
                <div className="mock-sidebar">
                  <span className="mock-btn-accent">Nova mensagem</span>
                  <span className="mock-item active">Entrada</span>
                  <span className="mock-item">Enviados</span>
                  <span className="mock-item">Rascunhos</span>
                  <span className="mock-item">Arquivo</span>
                </div>
                <div className="mock-content">
                  <div className="mock-row active">
                    <span className="mock-avatar">YE</span>
                    <div className="mock-meta">
                      <strong>Bem-vindo ao Yesode Mail!</strong>
                      <span>Caixa protegida por Yesode Identity · MFA ativo</span>
                    </div>
                  </div>
                  <div className="mock-row">
                    <span className="mock-avatar alt">EQ</span>
                    <div className="mock-meta">
                      <strong>Convite confirmado</strong>
                      <span>Permissão de envio e leitura liberada</span>
                    </div>
                  </div>
                  <div className="mock-reply-card">
                    <Sparkles size={15} />
                    <span>Criptografia em repouso e sessões isoladas por organização.</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="floating-pill pill-top">
              <ShieldCheck size={16} /> OIDC + PKCE · MFA obrigatório
            </div>
            <div className="floating-pill pill-bottom">
              <CheckCircle2 size={16} /> Zero anúncios · Zero rastreadores
            </div>
          </div>
        </section>

        <section id="recursos" className="features-section">
          <div className="section-head">
            <span className="section-kicker">Plataforma Yesode</span>
            <h2>Construído para equipes que levam comunicação a sério</h2>
            <p>
              Uma experiência simples e rápida para o dia a dia, sustentada por infraestrutura
              dedicada e controle total de acesso.
            </p>
          </div>
          <div className="feature-grid">
            <article className="feature-card">
              <span className="feature-icon">
                <Users size={22} />
              </span>
              <h3>Caixas compartilhadas sem dividir senhas</h3>
              <p>
                Cada membro entra com a própria conta Yesode Identity e recebe permissões granulares
                auditadas na caixa da equipe.
              </p>
            </article>
            <article className="feature-card">
              <span className="feature-icon">
                <Zap size={22} />
              </span>
              <h3>Interface leve e focada</h3>
              <p>
                Busca instantânea, filtros por não lidas, rascunhos persistentes e skeleton loading
                para resposta imediata em qualquer tela.
              </p>
            </article>
            <article id="seguranca" className="feature-card">
              <span className="feature-icon">
                <ShieldCheck size={22} />
              </span>
              <h3>Segurança Zero-Trust nativa</h3>
              <p>
                Sessões HttpOnly mantidas exclusivamente no servidor, proteção CSRF, MFA obrigatório
                e isolamento estrito por organização.
              </p>
            </article>
          </div>
        </section>

        <section className="landing-cta-band">
          <div>
            <h2>Quer fazer parte do Yesode Mail?</h2>
            <p>
              O acesso não é público para cadastro livre. Envie uma solicitação para nossa equipe
              pelo Yesode Console e retornaremos com seu convite.
            </p>
          </div>
          <button type="button" className="btn-cta btn-lg" onClick={openAccessModal}>
            Solicitar acesso <ArrowRight size={18} />
          </button>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-brand">
          <span className="brand-mark brand-mark-sm" aria-hidden="true">
            <Mail size={16} />
          </span>
          <strong>Yesode Mail</strong>
        </div>
        <span>Acesso restrito · Protegido por Yesode Identity</span>
      </footer>

      <dialog ref={modalRef} className="access-dialog" aria-labelledby="access-dialog-title">
        <header className="dialog-header">
          <div>
            <h2 id="access-dialog-title">Solicitar acesso ao Yesode Mail</h2>
            <p className="dialog-subtitle">
              Seu pedido é enviado diretamente ao Yesode Console para análise e emissão de convite.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Fechar"
            onClick={() => modalRef.current?.close()}
          >
            <X size={18} />
          </button>
        </header>

        {submitted ? (
          <div className="access-success" role="status">
            <CheckCircle2 size={36} />
            <h3>Solicitação enviada!</h3>
            <p>
              Recebemos seu pedido no Yesode Console. Nossa equipe analisará as informações e entrará
              em contato com seu convite individual.
            </p>
            <button type="button" className="btn-cta" onClick={() => modalRef.current?.close()}>
              Fechar
            </button>
          </div>
        ) : (
          <form className="access-form" onSubmit={handleSubmit} noValidate>
            <label className="honeypot" aria-hidden="true">
              Site
              <input
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </label>
            <label>
              Nome completo
              <input
                type="text"
                required
                minLength={2}
                maxLength={140}
                placeholder="Seu nome"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              E-mail para contato
              <input
                type="email"
                required
                maxLength={180}
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Organização ou equipe (opcional)
              <input
                type="text"
                maxLength={160}
                placeholder="Ex.: Equipe de Comunicação"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </label>
            <label>
              Como pretende usar o Yesode Mail? (opcional)
              <textarea
                rows={3}
                maxLength={2000}
                placeholder="Conte rapidamente sua necessidade..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            {formError && (
              <p className="inline-alert error" role="alert">
                {formError}
              </p>
            )}
            <p className="privacy-micro">
              Usaremos esses dados apenas para avaliar seu pedido e entrar em contato sobre o
              convite.
            </p>
            <div className="dialog-actions">
              <button
                type="button"
                className="btn-outline"
                onClick={() => modalRef.current?.close()}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-cta" disabled={submitting}>
                {submitting ? 'Enviando…' : 'Enviar solicitação'}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
