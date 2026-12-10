import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Calendar,
  Clock,
  User,
  Mail,
  FileText,
  Copy,
  CheckCircle2,
  Building2,
  MapPin,
  Globe,
  Palette,
  Send,
  Users,
} from 'lucide-react';
import {
  MeetingInvitationHtmlRenderer as MeetingInvitation,
  type GeneratedMeetingInvitation,
} from '../infrastructure/MeetingInvitationHtmlRenderer';
import type { MeetingInvitationInput } from '../domain/MeetingInvitation';
import { adminFetch } from '@/auth/adminFetch';
import './MeetingInvitePage.scss';

export const MeetingInvitePage: React.FC = () => {
  const { t } = useTranslation();
  const [formData, setFormData] = useState<MeetingInvitationInput>({
    clientName: '',
    clientEmail: '',
    ccEmail: '',
    subject: t('meetings.default_subject'),
    date: '',
    time: '',
    agenda: t('meetings.default_agenda'),
    meetingType: 'online',
    location: '',
    buttonColor: '#111827',
    accentColor: '#F59E0B',
  });

  const [generatedData, setGeneratedData] = useState<GeneratedMeetingInvitation | null>(null);
  const [copiedHtml, setCopiedHtml] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [emailStatus, setEmailStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const result = MeetingInvitation.build(formData, {
      subjectPrefix: t('meetings.email.subject_prefix'),
      headline: t('meetings.email.headline'),
      greetingPrefix: t('meetings.email.greeting_prefix'),
      greetingMiddle: t('meetings.email.greeting_middle'),
      greetingSuffix: t('meetings.email.greeting_suffix'),
      dateLabel: t('meetings.email.date_label'),
      timeLabel: t('meetings.email.time_label'),
      locationLabel: t('meetings.email.location_label'),
      ctaLabel: t('meetings.email.cta_label'),
      agendaLabel: t('meetings.email.agenda_label'),
      footerText: t('meetings.email.footer_text'),
      tagline: t('meetings.email.tagline'),
    });

    setGeneratedData(result);
    setCopiedHtml(false);
    setEmailStatus('idle');
  };

  const handleCopyRichText = () => {
    if (!generatedData) return;

    const container = document.createElement('div');
    container.innerHTML = generatedData.htmlEmail;
    container.style.position = 'fixed';
    container.style.pointerEvents = 'none';
    container.style.opacity = '0';
    document.body.appendChild(container);

    const range = document.createRange();
    range.selectNode(container);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);

    try {
      document.execCommand('copy');
      setCopiedHtml(true);
      setTimeout(() => setCopiedHtml(false), 3000);
    } catch (err) {
      console.error('Failed to copy rich HTML:', err);
    }

    selection?.removeAllRanges();
    document.body.removeChild(container);
  };

  const handleSendEmail = async () => {
    if (!generatedData) return;

    setIsSending(true);
    setEmailStatus('idle');

    try {
      const response = await adminFetch('/api/send-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: formData.clientEmail,
          cc: formData.ccEmail || undefined,
          subject: generatedData.emailSubject,
          html: generatedData.htmlEmail,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to send meeting email');
      }
      setEmailStatus('success');
      setTimeout(() => setEmailStatus('idle'), 4000);
    } catch (error) {
      console.error('Email send error:', error);
      setEmailStatus('error');
      setTimeout(() => setEmailStatus('idle'), 4000);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="yesod-app">
      <style>{`
        .yesod-app { min-height: 100vh; background-color: var(--text-primary); color: var(--border-subtle); font-family: 'Times New Roman', Times, serif; padding: 1rem; }
        @media (min-width: 768px) { .yesod-app { padding: 2rem; } }
        .yesod-header { max-width: 72rem; margin: 0 auto 2rem auto; display: flex; align-items: center; justify-content: space-between; }
        .header-brand { display: flex; align-items: center; gap: 0.75rem; }
        .header-icon { background-color: var(--bg-surface); padding: 0.5rem; border-radius: 0.5rem; color: #ffffff; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); }
        .header-text h1 { font-size: 1.5rem; font-weight: 700; color: var(--bg-surface); letter-spacing: -0.025em; margin: 0; }
        .header-text p { font-size: 0.875rem; color: var(--text-muted); margin: 0; }
        .yesod-main { max-width: 72rem; margin: 0 auto; display: grid; grid-template-columns: 1fr; gap: 2rem; }
        @media (min-width: 1024px) { .yesod-main { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        .yesod-section { background-color: #ffffff; border-radius: 1rem; box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05); border: 1px solid var(--text-primary); padding: 1.5rem; }
        @media (min-width: 768px) { .yesod-section { padding: 2rem; } }
        .section-title { font-size: 1.25rem; font-weight: 600; margin: 0 0 1.5rem 0; display: flex; align-items: center; gap: 0.5rem; border-bottom: 1px solid var(--text-primary); padding-bottom: 1rem; color: var(--bg-surface); }
        .yesod-form { display: flex; flex-direction: column; gap: 1.25rem; }
        .form-row { display: grid; grid-template-columns: 1fr; gap: 1.25rem; }
        @media (min-width: 768px) { .form-row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        .form-group { display: flex; flex-direction: column; gap: 0.375rem; }
        .form-group label { font-size: 0.875rem; font-weight: 500; color: var(--border-strong); display: flex; align-items: center; gap: 0.5rem; }
        .form-group label svg { color: var(--text-muted); }
        .yesod-input, .yesod-textarea { width: 100%; padding: 0.625rem 1rem; border-radius: 0.5rem; border: 1px solid var(--text-secondary); outline: none; transition: all 0.2s; box-sizing: border-box; font-family: inherit; }
        .yesod-input:focus, .yesod-textarea:focus { border-color: var(--bg-surface); box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.2); }
        .yesod-textarea { resize: none; }
        .radio-group { display: flex; gap: 1rem; }
        .radio-label { flex: 1; display: flex; align-items: center; justify-content: center; gap: 0.5rem; padding: 0.75rem; border-radius: 0.5rem; border: 1px solid var(--text-primary); cursor: pointer; transition: all 0.2s; color: #475569; }
        .hidden-radio { display: none; }
        .radio-label:hover { background-color: var(--text-primary); }
        .radio-label.is-active { background-color: var(--bg-surface); border-color: var(--bg-surface); color: #ffffff; }
        .fade-in { animation: fadeIn 0.3s ease-in-out; }
        .submit-btn { width: 100%; padding: 0.875rem 1rem; background-color: var(--bg-surface); color: #ffffff; font-weight: 600; border-radius: 0.5rem; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.5rem; font-size: 1.125rem; transition: background-color 0.2s; }
        .submit-btn:hover { background-color: var(--border-subtle); }
        .preview-section { display: flex; flex-direction: column; transition: all 0.3s; }
        .preview-section.is-empty { opacity: 0.5; filter: grayscale(100%); pointer-events: none; }
        .preview-content { display: flex; flex-direction: column; height: 100%; gap: 1rem; }
        .preview-header { background-color: var(--text-primary); padding: 0.75rem; border-radius: 0.5rem; border: 1px solid var(--text-primary); }
        .preview-header p { font-size: 0.875rem; color: #475569; margin: 0; }
        .preview-html { flex: 1; overflow-y: auto; border: 1px solid var(--text-primary); border-radius: 0.75rem; background-color: var(--text-primary); min-height: 400px; }
        .empty-state { flex: 1; min-height: 400px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1rem; background-color: var(--text-primary); border-radius: 0.75rem; border: 1px dashed var(--text-primary); color: var(--text-muted); }
        .empty-state svg { opacity: 0.2; }
        .empty-state p { text-align: center; max-width: 20rem; font-size: 0.875rem; margin: 0; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
      <header className="yesod-header">
        <div className="header-brand">
          <div className="header-icon">
            <Building2 size={28} />
          </div>
          <div className="header-text">
            <h1>Yesode Meetings</h1>
            <p>{t('meetings.subtitle')}</p>
          </div>
        </div>
      </header>

      <main className="yesod-main">
        <div className="yesod-form-container">
          <section className="yesod-section">
            <h2 className="section-title">
              <Calendar size={24} />
              {t('meetings.form_title')}
            </h2>

            <form onSubmit={handleGenerate} className="yesod-form">
              <div className="form-row">
                <div className="form-group">
                  <label>
                    <User size={16} /> {t('meetings.client_name')}
                  </label>
                  <input
                    required
                    type="text"
                    name="clientName"
                    value={formData.clientName}
                    onChange={handleChange}
                    placeholder={t('meetings.client_name_placeholder')}
                    className="yesod-input"
                  />
                </div>

                <div className="form-group">
                  <label>
                    <Mail size={16} /> {t('meetings.client_email')}
                  </label>
                  <input
                    required
                    type="email"
                    name="clientEmail"
                    value={formData.clientEmail}
                    onChange={handleChange}
                    placeholder="client@company.com"
                    className="yesod-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>
                  <Users size={16} /> {t('meetings.cc_email')}
                </label>
                <input
                  type="text"
                  name="ccEmail"
                  value={formData.ccEmail}
                  onChange={handleChange}
                  placeholder="cc1@company.com, cc2@company.com"
                  className="yesod-input"
                />
              </div>

              <div className="form-group">
                <label>
                  <FileText size={16} /> {t('meetings.subject')}
                </label>
                <input
                  required
                  type="text"
                  name="subject"
                  value={formData.subject}
                  onChange={handleChange}
                  className="yesod-input"
                />
              </div>

              <div className="form-group">
                <label>{t('meetings.modality')}</label>
                <div className="radio-group">
                  <label className={`radio-label ${formData.meetingType === 'online' ? 'is-active' : ''}`}>
                    <input
                      type="radio"
                      name="meetingType"
                      value="online"
                      checked={formData.meetingType === 'online'}
                      onChange={handleChange}
                      className="hidden-radio"
                    />
                    <Globe size={18} /> Online
                  </label>
                  <label className={`radio-label ${formData.meetingType === 'in_person' ? 'is-active' : ''}`}>
                    <input
                      type="radio"
                      name="meetingType"
                      value="in_person"
                      checked={formData.meetingType === 'in_person'}
                      onChange={handleChange}
                      className="hidden-radio"
                    />
                    <MapPin size={18} /> {t('meetings.in_person')}
                  </label>
                </div>
              </div>

              {formData.meetingType === 'in_person' && (
                <div className="form-group fade-in">
                  <label>
                    <MapPin size={16} /> {t('meetings.location')}
                  </label>
                  <input
                    required
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleChange}
                    className="yesod-input"
                  />
                </div>
              )}

              <div className="form-row">
                <div className="form-group">
                  <label>
                    <Calendar size={16} /> {t('meetings.date')}
                  </label>
                  <input
                    required
                    type="date"
                    name="date"
                    value={formData.date}
                    onChange={handleChange}
                    className="yesod-input"
                  />
                </div>

                <div className="form-group">
                  <label>
                    <Clock size={16} /> {t('meetings.time')}
                  </label>
                  <input
                    required
                    type="time"
                    name="time"
                    value={formData.time}
                    onChange={handleChange}
                    className="yesod-input"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>
                  <FileText size={16} /> {t('meetings.agenda')}
                </label>
                <textarea
                  name="agenda"
                  value={formData.agenda}
                  onChange={handleChange}
                  rows={3}
                  className="yesod-textarea"
                />
              </div>

              <button type="submit" className="submit-btn">
                <Palette size={20} />
                {t('meetings.generate_btn')}
              </button>
            </form>
          </section>
        </div>

        <section className={`yesod-section preview-section ${!generatedData ? 'is-empty' : ''}`}>
          <h2 className="section-title">
            <Mail size={24} />
            {t('meetings.preview_title')}
          </h2>

          {generatedData ? (
            <div className="preview-content">
              <div className="preview-header">
                <p>
                  <strong>{t('meetings.preview_subject')}:</strong> {generatedData.emailSubject}
                </p>
              </div>

              <div
                className="preview-html"
                dangerouslySetInnerHTML={{ __html: generatedData.htmlEmail }}
              />

              <div className="pt-4 flex flex-col gap-3">
                <button
                  onClick={handleSendEmail}
                  disabled={isSending}
                  className={`w-full py-4 px-4 font-semibold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 text-lg ${
                    emailStatus === 'success'
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : emailStatus === 'error'
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-violet-600 hover:bg-violet-700 text-white disabled:opacity-70 disabled:cursor-not-allowed'
                  }`}
                >
                  {isSending ? (
                    <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : emailStatus === 'success' ? (
                    <CheckCircle2 size={24} />
                  ) : (
                    <Send size={24} />
                  )}
                  {isSending
                    ? t('meetings.sending')
                    : emailStatus === 'success'
                    ? t('meetings.sent')
                    : emailStatus === 'error'
                    ? t('meetings.send_error')
                    : t('meetings.send_btn')}
                </button>

                <div className="flex items-center gap-4 my-2">
                  <div className="flex-1 h-px bg-slate-200" />
                  <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
                    {t('meetings.or_copy')}
                  </span>
                  <div className="flex-1 h-px bg-slate-200" />
                </div>

                <button
                  onClick={handleCopyRichText}
                  className={`w-full py-4 px-4 font-semibold rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 text-lg ${
                    copiedHtml
                      ? 'bg-slate-800 text-white'
                      : 'bg-white border-2 border-slate-200 text-slate-700 hover:border-slate-800 hover:text-slate-900'
                  }`}
                >
                  {copiedHtml ? <CheckCircle2 size={24} /> : <Copy size={24} />}
                  {copiedHtml ? t('meetings.copied') : t('meetings.copy_btn')}
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <Palette size={48} />
              <p>{t('meetings.empty_preview')}</p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default MeetingInvitePage;
