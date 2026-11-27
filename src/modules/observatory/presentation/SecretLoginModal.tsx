import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, KeyRound, Lock, Mail, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '@shared/context/AuthContext';

export const SecretLoginModal: React.FC = () => {
  const { t } = useTranslation();
  const { isLoginModalOpen, closeLoginModal, login, setupRequired, sessionError, setupInitialAdmins } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  if (!isLoginModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    if (setupRequired) {
      setIsSubmitting(true);
      const res = await setupInitialAdmins(
        [{ email: email.trim().toLowerCase(), password }],
        setupToken
      );
      setIsSubmitting(false);
      if (res.ok) {
        setPassword('');
        setSetupToken('');
        closeLoginModal();
        navigate('/admin');
      } else {
        setErrorMsg(res.error || t('admin.auth.setupFailed'));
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
      setErrorMsg(res.error || t('admin.auth.invalidCredentials'));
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
      padding: '1rem',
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
        color: '#FFFFFF',
      }}>
        <button
          onClick={closeLoginModal}
          aria-label={t('admin.auth.closeModal')}
          style={{
            position: 'absolute',
            top: '1.25rem',
            right: '1.25rem',
            background: 'transparent',
            border: 'none',
            color: '#6B7280',
            cursor: 'pointer',
            padding: '0.25rem',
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
            color: '#C4A962',
          }}>
            <Lock size={26} />
          </div>
          <h3 style={{ fontSize: '1.35rem', fontWeight: 700, margin: '0 0 0.45rem 0', color: '#FFFFFF' }}>
            {setupRequired ? t('admin.auth.setupTitle') : t('admin.auth.restrictedTitle')}
          </h3>
          <p style={{ fontSize: '0.86rem', color: '#9CA3AF', margin: 0 }}>
            {setupRequired ? t('admin.auth.setupSubtitle') : t('admin.auth.loginSubtitle')}
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div style={{ position: 'relative' }}>
            <Mail size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
            <input
              type="email"
              autoComplete="email"
              placeholder={t('admin.auth.emailPlaceholder')}
              value={email}
              onChange={(e) => { setEmail(e.target.value); setErrorMsg(null); }}
              required
              autoFocus
              style={modalInputStyle(Boolean(activeError))}
            />
          </div>

          <div style={{ position: 'relative' }}>
            <KeyRound size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
            <input
              type="password"
              autoComplete={setupRequired ? 'new-password' : 'current-password'}
              placeholder={setupRequired ? t('admin.auth.initialPasswordPlaceholder') : t('admin.auth.passwordPlaceholder')}
              value={password}
              onChange={(e) => { setPassword(e.target.value); setErrorMsg(null); }}
              required
              style={modalInputStyle(Boolean(activeError))}
            />
          </div>

          {setupRequired && (
            <div style={{ position: 'relative' }}>
              <ShieldCheck size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#6B7280' }} />
              <input
                type="password"
                autoComplete="off"
                placeholder={t('admin.auth.setupTokenPlaceholder')}
                value={setupToken}
                onChange={(e) => { setSetupToken(e.target.value); setErrorMsg(null); }}
                required
                style={modalInputStyle(Boolean(activeError))}
              />
            </div>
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
              boxShadow: '0 4px 14px rgba(196, 169, 98, 0.3)',
            }}
          >
            {isSubmitting
              ? t('admin.auth.verifying')
              : setupRequired
                ? t('admin.auth.setupAction')
                : t('admin.auth.loginAction')}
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
