import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';

export interface AdminLoginPageProps {
  redirectTo?: string;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({ redirectTo = '/admin' }) => {
  const { t } = useTranslation();
  const { isAuthenticated, isCheckingAuth, login, setupRequired, sessionError, setupInitialAdmins } =
    useAuth();
  const [email, setEmail] = useState('');
  const [totpRequired, setTotpRequired] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const setupTokenRef = useRef<HTMLInputElement>(null);
  const totpRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isCheckingAuth && isAuthenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, isCheckingAuth, navigate, redirectTo]);

  const clearSensitiveInputs = () => {
    if (passwordRef.current) passwordRef.current.value = '';
    if (setupTokenRef.current) setupTokenRef.current.value = '';
    if (totpRef.current) totpRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    const passwordVal = passwordRef.current?.value || '';
    const setupTokenVal = setupTokenRef.current?.value || '';
    const totpVal = totpRef.current?.value || '';

    if (setupRequired) {
      setIsSubmitting(true);
      try {
        const res = await setupInitialAdmins(
          [{ email: email.trim().toLowerCase(), password: passwordVal }],
          setupTokenVal
        );
        if (res.ok) {
          clearSensitiveInputs();
          navigate(redirectTo, { replace: true });
        } else {
          setErrorMsg(res.error || t('admin.auth.setupFailed'));
        }
      } finally {
        setIsSubmitting(false);
        if (passwordRef.current) passwordRef.current.value = '';
        if (setupTokenRef.current) setupTokenRef.current.value = '';
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await login(email, passwordVal, totpRequired ? totpVal : undefined);
      if (res.ok) {
        clearSensitiveInputs();
        navigate(redirectTo, { replace: true });
      } else if (res.totpRequired) {
        setTotpRequired(true);
        if (res.error) setErrorMsg(res.error);
        if (totpRef.current) {
          totpRef.current.value = '';
          totpRef.current.focus();
        }
      } else {
        setErrorMsg(res.error || t('admin.auth.invalidCredentials'));
        if (passwordRef.current) passwordRef.current.value = '';
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeError = errorMsg || sessionError;

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#070b14',
        padding: '1.5rem',
        color: '#f8fafc',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: '14px',
          padding: '2rem',
          boxShadow: '0 24px 48px rgba(0, 0, 0, 0.45)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'rgba(56, 189, 248, 0.14)',
              color: '#38bdf8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {setupRequired ? <KeyRound size={18} /> : <Lock size={18} />}
          </div>
          <div>
            <h1 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>
              {setupRequired ? t('admin.auth.setupTitle') : t('admin.auth.loginTitle')}
            </h1>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
              {t('admin.portalSubtitle')}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
            <span style={{ color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Mail size={14} /> {t('admin.auth.emailLabel')}
            </span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              placeholder={t('admin.auth.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
              style={{
                padding: '0.7rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid #334155',
                background: '#0b1120',
                color: '#f8fafc',
                fontSize: '0.92rem',
              }}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
            <span style={{ color: '#cbd5e1' }}>{t('admin.auth.passwordLabel')}</span>
            <input
              ref={passwordRef}
              type="password"
              name="password"
              autoComplete={setupRequired ? 'new-password' : 'current-password'}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              placeholder={
                setupRequired
                  ? t('admin.auth.initialPasswordPlaceholder')
                  : t('admin.auth.passwordPlaceholder')
              }
              required
              style={{
                padding: '0.7rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid #334155',
                background: '#0b1120',
                color: '#f8fafc',
                fontSize: '0.92rem',
              }}
            />
          </label>

          {totpRequired && !setupRequired && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
              <span style={{ color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <ShieldCheck size={14} /> Código 2FA (Authenticator)
              </span>
              <input
                ref={totpRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoComplete="one-time-code"
                placeholder="000000"
                required
                autoFocus
                style={{
                  padding: '0.7rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #0284c7',
                  background: '#0b1120',
                  color: '#f8fafc',
                  fontSize: '1.05rem',
                  letterSpacing: '0.25em',
                  fontFamily: 'monospace',
                }}
              />
            </label>
          )}

          {setupRequired && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
              <span style={{ color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <ShieldCheck size={14} /> {t('admin.auth.setupTokenLabel')}
              </span>
              <input
                ref={setupTokenRef}
                type="password"
                name="setupToken"
                autoComplete="off"
                spellCheck={false}
                placeholder={t('admin.auth.setupTokenPlaceholder')}
                required
                style={{
                  padding: '0.7rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #334155',
                  background: '#0b1120',
                  color: '#f8fafc',
                  fontSize: '0.92rem',
                }}
              />
            </label>
          )}

          {activeError && (
            <div
              style={{
                padding: '0.65rem 0.85rem',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#fca5a5',
                fontSize: '0.84rem',
              }}
            >
              {activeError}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            style={{
              marginTop: '0.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              border: 'none',
              background: '#0284c7',
              color: '#ffffff',
              fontWeight: 600,
              fontSize: '0.92rem',
              cursor: isSubmitting ? 'wait' : 'pointer',
              opacity: isSubmitting ? 0.7 : 1,
            }}
          >
            <span>
              {setupRequired
                ? t('admin.auth.setupAction')
                : totpRequired
                  ? 'Verificar 2FA e Entrar'
                  : t('admin.auth.loginAction')}
            </span>
            <ArrowRight size={16} />
          </button>
        </form>
      </div>
    </div>
  );
};

export default AdminLoginPage;
