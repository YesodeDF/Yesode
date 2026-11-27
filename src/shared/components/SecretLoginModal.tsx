import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Lock, X, ArrowRight, KeyRound, Mail } from 'lucide-react';

const YESODE_OPERATORS = ['filipe.nogueira@yesode.com', 'davi.ribeiro@yesode.com'];

export const SecretLoginModal: React.FC = () => {
  const { isLoginModalOpen, closeLoginModal, login, setupRequired, sessionError, setupInitialAdmins } = useAuth();
  const [email, setEmail] = useState('filipe.nogueira@yesode.com');
  const [password, setPassword] = useState('');
  const [daviPassword, setDaviPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  if (!isLoginModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    if (setupRequired) {
      const users = [{ email: 'filipe.nogueira@yesode.com', password: password.trim() }];
      if (daviPassword.trim()) {
        users.push({ email: 'davi.ribeiro@yesode.com', password: daviPassword.trim() });
      }
      setIsSubmitting(true);
      const res = await setupInitialAdmins(users);
      setIsSubmitting(false);
      if (res.ok) {
        setPassword('');
        setDaviPassword('');
        closeLoginModal();
        navigate('/admin');
      } else {
        setErrorMsg(res.error || 'Falha ao gravar acessos iniciais no Neon.');
      }
      return;
    }

    setIsSubmitting(true);
    const res = await login(email, password);
    setIsSubmitting(false);
    if (res.ok) {
      setPassword('');
      closeLoginModal();
      navigate('/admin');
    } else {
      setErrorMsg(res.error || 'E-mail ou senha inválidos.');
    }
  };

  const activeError = errorMsg || sessionError;

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 9999,
      backgroundColor: 'rgba(8, 9, 12, 0.85)',
      backdropFilter: 'blur(12px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1rem'
    }}>
      <div style={{
        position: 'relative',
        width: '100%',
        maxWidth: '440px',
        backgroundColor: '#12141A',
        border: '1px solid rgba(196, 169, 98, 0.25)',
        borderRadius: '16px',
        padding: '2rem',
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6), 0 0 30px rgba(196, 169, 98, 0.15)',
        color: '#FFFFFF'
      }}>
        <button
          onClick={closeLoginModal}
          style={{
            position: 'absolute',
            top: '1.25rem',
            right: '1.25rem',
            background: 'transparent',
            border: 'none',
            color: '#6B7280',
            cursor: 'pointer',
            padding: '0.25rem'
          }}
        >
          <X size={20} />
        </button>

        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '56px',
            height: '56px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(196, 169, 98, 0.2) 0%, rgba(224, 194, 119, 0.05) 100%)',
            border: '1px solid rgba(196, 169, 98, 0.3)',
            marginBottom: '1rem',
            color: '#C4A962'
          }}>
            <Lock size={26} />
          </div>
          <h3 style={{ fontSize: '1.35rem', fontWeight: 700, margin: '0 0 0.45rem 0', color: '#FFFFFF' }}>
            {setupRequired ? 'Configurar Acessos no Neon' : 'Acesso Restrito'}
          </h3>
          <p style={{ fontSize: '0.86rem', color: '#9CA3AF', margin: 0 }}>
            {setupRequired
              ? 'Primeiro acesso: defina senhas iniciais para Filipe e Davi.'
              : 'Login por e-mail e senha validados no Neon Postgres.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          {setupRequired ? (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <span style={{ fontSize: '0.76rem', color: '#C4A962', fontWeight: 600 }}>
                  filipe.nogueira@yesode.com (obrigatório)
                </span>
                <div style={{ position: 'relative' }}>
                  <KeyRound size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
                  <input
                    type="password"
                    placeholder="Senha inicial de Filipe (mín. 10 chars)"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setErrorMsg(null); }}
                    autoFocus
                    style={modalInputStyle(Boolean(activeError))}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <span style={{ fontSize: '0.76rem', color: '#C4A962', fontWeight: 600 }}>
                  davi.ribeiro@yesode.com (opcional agora)
                </span>
                <div style={{ position: 'relative' }}>
                  <KeyRound size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
                  <input
                    type="password"
                    placeholder="Senha inicial de Davi (mín. 10 chars)"
                    value={daviPassword}
                    onChange={(e) => { setDaviPassword(e.target.value); setErrorMsg(null); }}
                    style={modalInputStyle(Boolean(activeError))}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {YESODE_OPERATORS.map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => { setEmail(op); setErrorMsg(null); }}
                    style={{
                      padding: '0.28rem 0.6rem',
                      borderRadius: '8px',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: email.toLowerCase() === op ? '1px solid rgba(196, 169, 98, 0.5)' : '1px solid rgba(255,255,255,0.12)',
                      backgroundColor: email.toLowerCase() === op ? 'rgba(196, 169, 98, 0.16)' : '#08090C',
                      color: email.toLowerCase() === op ? '#C4A962' : '#9CA3AF',
                    }}
                  >
                    {op.split('@')[0]}
                  </button>
                ))}
              </div>

              <div style={{ position: 'relative' }}>
                <Mail size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="E-mail Yesode"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setErrorMsg(null); }}
                  style={modalInputStyle(Boolean(activeError))}
                />
              </div>

              <div style={{ position: 'relative' }}>
                <KeyRound size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Senha de acesso"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrorMsg(null); }}
                  autoFocus
                  style={modalInputStyle(Boolean(activeError))}
                />
              </div>
            </>
          )}

          {activeError && (
            <p style={{ fontSize: '0.8rem', color: '#EF4444', margin: '-0.25rem 0 0 0', textAlign: 'center' }}>
              {activeError}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            style={{
              width: '100%',
              padding: '0.875rem',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #C4A962 0%, #E0C277 100%)',
              color: '#0A0F1C',
              fontWeight: 700,
              fontSize: '1rem',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              boxShadow: '0 4px 14px rgba(196, 169, 98, 0.3)'
            }}
          >
            {isSubmitting
              ? 'Verificando...'
              : setupRequired
              ? 'Gravar no Neon & Entrar'
              : 'Entrar no Sistema'}
            <ArrowRight size={18} />
          </button>
        </form>
      </div>
    </div>
  );
};

function modalInputStyle(hasError: boolean): React.CSSProperties {
  return {
    width: '100%',
    padding: '0.85rem 1rem 0.85rem 2.75rem',
    backgroundColor: '#08090C',
    border: hasError ? '1px solid #EF4444' : '1px solid rgba(255, 255, 255, 0.12)',
    borderRadius: '10px',
    color: '#FFFFFF',
    fontSize: '0.94rem',
    outline: 'none',
    transition: 'border-color 0.2s',
  };
}
