import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@shared/context/AuthContext';
import { Lock, KeyRound, ArrowRight, ShieldCheck, Mail } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login, setupRequired, sessionError, setupInitialAdmin } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('filipe.nogueira@yesode.com');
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
      if (password.trim() !== confirmPassword.trim()) {
        setErrorMsg('As senhas digitadas não coincidem.');
        return;
      }
      setIsSubmitting(true);
      const res = await setupInitialAdmin(password, email);
      setIsSubmitting(false);
      if (res.ok) {
        navigate(from, { replace: true });
      } else {
        setErrorMsg(res.error || 'Falha ao gravar senha inicial no Neon.');
      }
      return;
    }

    setIsSubmitting(true);
    const res = await login(password);
    setIsSubmitting(false);
    if (res.ok) {
      navigate(from, { replace: true });
    } else {
      setErrorMsg(res.error || 'Senha incorreta. Verifique suas credenciais.');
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
        maxWidth: '420px',
        backgroundColor: '#12141A',
        border: '1px solid rgba(196, 169, 98, 0.25)',
        borderRadius: '20px',
        padding: '2.5rem',
        boxShadow: '0 25px 60px rgba(0, 0, 0, 0.7), 0 0 40px rgba(196, 169, 98, 0.12)',
        color: '#FFFFFF'
      }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '64px',
            height: '64px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, rgba(196, 169, 98, 0.25) 0%, rgba(224, 194, 119, 0.05) 100%)',
            border: '1px solid rgba(196, 169, 98, 0.35)',
            marginBottom: '1.25rem',
            color: '#C4A962'
          }}>
            <Lock size={30} />
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.25rem 0.65rem', borderRadius: '999px', backgroundColor: 'rgba(196, 169, 98, 0.15)', border: '1px solid rgba(196, 169, 98, 0.3)', color: '#C4A962', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '0.75rem' }}>
            <ShieldCheck size={14} /> Câmara Secreta Yesode
          </div>

          <h2 style={{ fontSize: '1.65rem', fontWeight: 800, margin: '0 0 0.5rem 0', color: '#FFFFFF', letterSpacing: '-0.02em' }}>
            {setupRequired ? 'Primeiro Acesso · Neon DB' : 'Login Interno'}
          </h2>
          <p style={{ fontSize: '0.9rem', color: '#9CA3AF', margin: 0, lineHeight: '1.5' }}>
            {setupRequired
              ? 'Defina a senha mestra inicial que será gravada com scrypt no banco Neon.'
              : 'Credencial verificada diretamente no banco Neon.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
          {setupRequired && (
            <div style={{ position: 'relative' }}>
              <Mail size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
              <input
                type="email"
                placeholder="E-mail do administrador"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setErrorMsg(null); }}
                style={{
                  width: '100%',
                  padding: '0.9rem 1rem 0.9rem 2.8rem',
                  backgroundColor: '#08090C',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '12px',
                  color: '#FFFFFF',
                  fontSize: '0.95rem',
                  outline: 'none'
                }}
              />
            </div>
          )}

          <div style={{ position: 'relative' }}>
            <KeyRound size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
            <input
              type="password"
              placeholder={setupRequired ? 'Nova senha mestra (mín. 10 caracteres)' : 'Senha de operador'}
              value={password}
              onChange={(e) => { setPassword(e.target.value); setErrorMsg(null); }}
              autoFocus
              style={{
                width: '100%',
                padding: '0.9rem 1rem 0.9rem 2.8rem',
                backgroundColor: '#08090C',
                border: activeError ? '1px solid #EF4444' : '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '12px',
                color: '#FFFFFF',
                fontSize: '0.95rem',
                outline: 'none'
              }}
            />
          </div>

          {setupRequired && (
            <div style={{ position: 'relative' }}>
              <KeyRound size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
              <input
                type="password"
                placeholder="Confirmar nova senha mestra"
                value={confirmPassword}
                onChange={(e) => { setConfirmPassword(e.target.value); setErrorMsg(null); }}
                style={{
                  width: '100%',
                  padding: '0.9rem 1rem 0.9rem 2.8rem',
                  backgroundColor: '#08090C',
                  border: activeError ? '1px solid #EF4444' : '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '12px',
                  color: '#FFFFFF',
                  fontSize: '0.95rem',
                  outline: 'none'
                }}
              />
            </div>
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
              ? 'Salvar Senha & Entrar'
              : 'Acessar Sistema'}
            <ArrowRight size={18} />
          </button>
        </form>
      </div>
    </div>
  );
};
