import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, KeyRound, Lock, Mail } from 'lucide-react';
import { useAuth } from '@shared/context/AuthContext';

const YESODE_OPERATORS = ['filipe.nogueira@yesode.com', 'davi.ribeiro@yesode.com'];

export const AdminLoginPage: React.FC = () => {
  const { t } = useTranslation();
  const { isAuthenticated, isCheckingAuth, login, setupRequired, sessionError, setupInitialAdmins } = useAuth();
  const [email, setEmail] = useState(YESODE_OPERATORS[0]);
  const [password, setPassword] = useState('');
  const [secondaryPassword, setSecondaryPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isCheckingAuth && isAuthenticated) {
      navigate('/admin', { replace: true });
    }
  }, [isAuthenticated, isCheckingAuth, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    if (setupRequired) {
      const users = [{ email: YESODE_OPERATORS[0], password: password.trim() }];
      if (secondaryPassword.trim()) {
        users.push({ email: YESODE_OPERATORS[1], password: secondaryPassword.trim() });
      }
      setIsSubmitting(true);
      const res = await setupInitialAdmins(users);
      setIsSubmitting(false);
      if (res.ok) {
        navigate('/admin', { replace: true });
      } else {
        setErrorMsg(res.error || t('admin.auth.setupFailed'));
      }
      return;
    }

    setIsSubmitting(true);
    const res = await login(email, password);
    setIsSubmitting(false);
    if (res.ok) {
      navigate('/admin', { replace: true });
    } else {
      setErrorMsg(res.error || t('admin.auth.invalidCredentials'));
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
          {!setupRequired && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
              <span style={{ color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Mail size={14} /> {t('admin.auth.emailLabel')}
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
            <span style={{ color: '#cbd5e1' }}>
              {setupRequired ? `${t('admin.auth.passwordLabel')} (${YESODE_OPERATORS[0]})` : t('admin.auth.passwordLabel')}
            </span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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

          {setupRequired && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
              <span style={{ color: '#cbd5e1' }}>
                {`${t('admin.auth.passwordLabel')} (${YESODE_OPERATORS[1]} - ${t('admin.auth.optional')})`}
              </span>
              <input
                type="password"
                value={secondaryPassword}
                onChange={(e) => setSecondaryPassword(e.target.value)}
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
            <span>{setupRequired ? t('admin.auth.setupAction') : t('admin.auth.loginAction')}</span>
            <ArrowRight size={16} />
          </button>
        </form>
      </div>
    </div>
  );
};

export default AdminLoginPage;
