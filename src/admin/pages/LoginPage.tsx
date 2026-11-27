import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@shared/context/AuthContext';
import { Lock, KeyRound, ArrowRight, ShieldCheck, Mail } from 'lucide-react';

const YESODE_OPERATORS = ['filipe.nogueira@yesode.com', 'davi.ribeiro@yesode.com'];

export const LoginPage: React.FC = () => {
  const { login, setupRequired, sessionError, setupInitialAdmins } = useAuth();
  const [email, setEmail] = useState('filipe.nogueira@yesode.com');
  const [password, setPassword] = useState('');
  const [daviPassword, setDaviPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/admin';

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
        navigate(from, { replace: true });
      } else {
        setErrorMsg(res.error || 'Falha ao gravar acessos iniciais no Neon.');
      }
      return;
    }

    setIsSubmitting(true);
    const res = await login(email, password);
    setIsSubmitting(false);
    if (res.ok) {
      navigate(from, { replace: true });
    } else {
      setErrorMsg(res.error || 'E-mail ou senha inválidos.');
    }
  };

  const activeError = errorMsg || sessionError;

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#08090C',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '1.5rem',
      fontFamily: 'Inter, sans-serif'
    }}>
      <div style={{
        width: '100%',
        maxWidth: '450px',
        backgroundColor: '#12141A',
        border: '1px solid rgba(196, 169, 98, 0.25)',
        borderRadius: '20px',
        padding: '2.25rem',
        boxShadow: '0 25px 60px rgba(0, 0, 0, 0.7), 0 0 40px rgba(196, 169, 98, 0.12)',
        color: '#FFFFFF'
      }}>
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '60px',
            height: '60px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, rgba(196, 169, 98, 0.25) 0%, rgba(224, 194, 119, 0.05) 100%)',
            border: '1px solid rgba(196, 169, 98, 0.35)',
            marginBottom: '1rem',
            color: '#C4A962'
          }}>
            <Lock size={28} />
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.25rem 0.65rem', borderRadius: '999px', backgroundColor: 'rgba(196, 169, 98, 0.15)', border: '1px solid rgba(196, 169, 98, 0.3)', color: '#C4A962', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.75rem' }}>
            <ShieldCheck size={14} /> Câmara Secreta Yesode
          </div>

          <h2 style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0 0 0.45rem 0', color: '#FFFFFF', letterSpacing: '-0.02em' }}>
            {setupRequired ? 'Primeiro Acesso · Neon DB' : 'Login Interno'}
          </h2>
          <p style={{ fontSize: '0.88rem', color: '#9CA3AF', margin: 0, lineHeight: '1.5' }}>
            {setupRequired
              ? 'Crie as senhas iniciais (scrypt no Neon) para Filipe e Davi.'
              : 'Entre com seu e-mail corporativo Yesode validado no banco Neon.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {setupRequired ? (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#C4A962', fontWeight: 600 }}>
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
                    style={fieldInputStyle(Boolean(activeError))}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#C4A962', fontWeight: 600 }}>
                  davi.ribeiro@yesode.com (opcional agora — pode criar depois)
                </span>
                <div style={{ position: 'relative' }}>
                  <KeyRound size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
                  <input
                    type="password"
                    placeholder="Senha inicial de Davi (mín. 10 chars)"
                    value={daviPassword}
                    onChange={(e) => { setDaviPassword(e.target.value); setErrorMsg(null); }}
                    style={fieldInputStyle(Boolean(activeError))}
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
                      padding: '0.3rem 0.6rem',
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
                  style={fieldInputStyle(Boolean(activeError))}
                />
              </div>

              <div style={{ position: 'relative' }}>
                <KeyRound size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Senha de operador"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrorMsg(null); }}
                  autoFocus
                  style={fieldInputStyle(Boolean(activeError))}
                />
              </div>
            </>
          )}

          {activeError && (
            <p style={{ fontSize: '0.825rem', color: '#EF4444', margin: '-0.25rem 0 0 0', textAlign: 'center' }}>
              {activeError}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            style={{
              width: '100%',
              padding: '0.9rem',
              borderRadius: '12px',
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
              boxShadow: '0 4px 16px rgba(196, 169, 98, 0.3)'
            }}
          >
            {isSubmitting
              ? 'Validando no Neon...'
              : setupRequired
              ? 'Gravar Acessos no Neon & Entrar'
              : 'Acessar Sistema'}
            <ArrowRight size={18} />
          </button>
        </form>
      </div>
    </div>
  );
};

function fieldInputStyle(hasError: boolean): React.CSSProperties {
  return {
    width: '100%',
    padding: '0.88rem 1rem 0.88rem 2.8rem',
    backgroundColor: '#08090C',
    border: hasError ? '1px solid #EF4444' : '1px solid rgba(255, 255, 255, 0.12)',
    borderRadius: '12px',
    color: '#FFFFFF',
    fontSize: '0.94rem',
    outline: 'none',
  };
}
