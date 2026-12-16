import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Building2, Clock, Mail, ShieldCheck, Sparkles, User } from 'lucide-react';
import { getYesodeReferralContext, trackEvent } from '@yesode/shared/telemetry';
import { Button, Container, Input, Section, ToastRegion, useToast } from '@/design-system';
import { Lead } from '../domain/Lead';
import { DomainError, type LeadField } from '../domain/LeadErrors';
import './LeadCaptureSection.css';

type Errors = Partial<Record<LeadField, string>>;

export const LeadCaptureSection: React.FC = () => {
  const { t, i18n } = useTranslation();
  const [formData, setFormData] = useState({ name: '', email: '', company: '' });
  const [honeypot, setHoneypot] = useState('');
  const [mountedAt] = useState(() => Date.now());
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [formStarted, setFormStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const { toasts, show, dismiss } = useToast();

  const validateWithDomain = (data: { name: string; email: string; company: string }): Errors => {
    const validationErrors: Errors = {};
    try {
      Lead.create(data);
    } catch (err: unknown) {
      if (err instanceof DomainError) {
        validationErrors[err.field] = t(`capture.${err.code}`, { defaultValue: err.message });
      }
    }
    return validationErrors;
  };

  const fieldError = (key: LeadField) => (touched[key] ? errors[key] : undefined);

  const onChange = (key: LeadField, value: string) => {
    if (!formStarted && value.length > 0) {
      setFormStarted(true);
      trackEvent('contact_form_start', { form_id: 'lead_capture', page_path: window.location.pathname });
    }
    const next = { ...formData, [key]: value };
    setFormData(next);
    if (touched[key]) setErrors(validateWithDomain(next));
  };

  const onBlur = (key: LeadField) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    setErrors(validateWithDomain(formData));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validation = validateWithDomain(formData);
    setErrors(validation);
    setTouched({ name: true, email: true, company: true });
    if (Object.keys(validation).length > 0) {
      trackEvent('form_submit_error', { reason: 'client_validation' });
      return;
    }

    setLoading(true);
    trackEvent('form_submit_attempt', { company: formData.company });

    try {
      const referral = getYesodeReferralContext();
      let fallbackSource = 'direct';
      let fallbackMedium = 'direct';
      try {
        if (document.referrer) {
          fallbackSource = new URL(document.referrer).hostname;
          fallbackMedium = /google\.|bing\.|duckduckgo\.|yahoo\.|chatgpt\.com|perplexity\.ai/i.test(fallbackSource)
            ? 'organic'
            : 'referral';
        }
      } catch {
        // ignore invalid referrer
      }

      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Timestamp': String(mountedAt),
        },
        body: JSON.stringify({
          ...formData,
          locale: i18n.language,
          website_url: honeypot,
          attribution: referral
            ? {
                source: referral.utm_source,
                medium: referral.utm_medium,
                campaign: referral.utm_campaign || 'footer',
                landingRoute: referral.landingRoute,
              }
            : {
                source: fallbackSource,
                medium: fallbackMedium,
                campaign: 'organic',
                landingRoute: typeof window !== 'undefined' ? window.location.pathname : '/pt',
              },
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        trackEvent('form_submit_success');
        trackEvent('contact_form_submit', {
          form_id: 'lead_capture',
          language: document.documentElement.lang || 'pt',
        });
        show({
          severity: 'success',
          summary: t('capture.toast_success_summary'),
          detail: t('capture.toast_success_detail'),
          life: 5000,
        });
        setFormData({ name: '', email: '', company: '' });
        setTouched({});
        setErrors({});
      } else {
        const errorMsg = data.code
          ? t(`capture.${data.code}`, { defaultValue: data.message })
          : data.errors
          ? data.errors[0]?.message
          : data.message;
        trackEvent('form_submit_error', { reason: 'server', message: errorMsg ?? null });
        show({
          severity: 'error',
          summary: t('capture.toast_error_summary'),
          detail: errorMsg || t('capture.toast_error_detail'),
          life: 5000,
        });
      }
    } catch {
      trackEvent('form_submit_error', { reason: 'network' });
      show({
        severity: 'info',
        summary: t('capture.toast_network_summary'),
        detail: t('capture.toast_network_detail'),
        life: 5000,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Section surface="brand" id="contact" className="ys-v2-capture">
      <ToastRegion toasts={toasts} onDismiss={dismiss} />
      <Container>
        <div className="ys-v2-capture__grid">
          <aside className="ys-v2-capture__copy">
            <span className="ys-v2-capture__eyebrow">{t('capture.eyebrow')}</span>
            <h2 className="ys-v2-capture__title">
              {t('capture.headline')}
              {t('capture.headline_highlight')}
              {t('capture.headline_suffix')}
            </h2>
            <p className="ys-v2-capture__pitch">{t('capture.pitch')}</p>

            <ul className="ys-v2-capture__perks">
              <li>
                <span className="ys-v2-capture__perk-icon" aria-hidden="true">
                  <Clock size={14} strokeWidth={2.4} />
                </span>
                <span>
                  {t('capture.perk_response')}
                  <strong>{t('capture.perk_response_bold')}</strong>
                </span>
              </li>
              <li>
                <span className="ys-v2-capture__perk-icon" aria-hidden="true">
                  <ShieldCheck size={14} strokeWidth={2.4} />
                </span>
                <span>{t('capture.perk_nda')}</span>
              </li>
              <li>
                <span className="ys-v2-capture__perk-icon" aria-hidden="true">
                  <Sparkles size={14} strokeWidth={2.4} />
                </span>
                <span>{t('capture.perk_diag')}</span>
              </li>
            </ul>
          </aside>

          <div className="ys-v2-capture__card" data-surface="elevated">
            <div className="ys-v2-capture__card-head">
              <span className="ys-v2-capture__card-kicker">{t('capture.box_title')}</span>
            </div>

            <form className="ys-v2-capture__form" noValidate onSubmit={handleSubmit}>
              <div className="ys-v2-capture__honeypot" aria-hidden="true">
                <label htmlFor="website_url">Website</label>
                <input
                  type="text"
                  id="website_url"
                  name="website_url"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <Input
                id="lead-name"
                label={t('capture.label_name')}
                icon={<User size={15} strokeWidth={2} aria-hidden="true" />}
                placeholder={t('capture.placeholder_name')}
                value={formData.name}
                onChange={(e) => onChange('name', e.target.value)}
                onBlur={() => onBlur('name')}
                disabled={loading}
                error={fieldError('name')}
                required
              />

              <Input
                id="lead-email"
                type="email"
                label={t('capture.label_email')}
                icon={<Mail size={15} strokeWidth={2} aria-hidden="true" />}
                placeholder={t('capture.placeholder_email')}
                value={formData.email}
                onChange={(e) => onChange('email', e.target.value)}
                onBlur={() => onBlur('email')}
                disabled={loading}
                error={fieldError('email')}
                required
              />

              <Input
                id="lead-company"
                label={t('capture.label_company')}
                icon={<Building2 size={15} strokeWidth={2} aria-hidden="true" />}
                placeholder={t('capture.placeholder_company')}
                value={formData.company}
                onChange={(e) => onChange('company', e.target.value)}
                onBlur={() => onBlur('company')}
                disabled={loading}
                error={fieldError('company')}
                required
              />

              <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
                <span>{loading ? t('capture.submit_loading') : t('capture.submit')}</span>
                {!loading && <ArrowRight size={16} strokeWidth={2.4} aria-hidden="true" />}
              </Button>

              <p className="ys-v2-capture__disclaimer">{t('capture.disclaimer')}</p>
            </form>
          </div>
        </div>
      </Container>
    </Section>
  );
};
