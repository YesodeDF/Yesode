import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar, CheckCircle2, Copy, Mail, MapPin, Plus, Send, Video } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { useConsoleLang } from '@/i18n/consoleLocale';
import { useToast } from '@/presentation/components/ToastProvider';
import { FieldError } from '@/presentation/forms/FieldError';
import {
  getValidationSummaryTitle,
  hasValidationErrors,
  validateEmail,
  validateRequiredDate,
  validateRequiredText,
} from '@/presentation/forms/formValidation';
import {
  MeetingInvitationHtmlRenderer,
  type GeneratedMeetingInvitation,
} from '../infrastructure/MeetingInvitationHtmlRenderer';
import type { MeetingRecord } from '../MeetingsRepository';

export const MeetingsPage: React.FC = () => {
  const { t } = useTranslation();
  const toast = useToast();
  const { lang } = useConsoleLang();

  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [ccEmail, setCcEmail] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [meetingType, setMeetingType] = useState<'online' | 'in_person'>('online');
  const [location, setLocation] = useState('');
  const [agenda, setAgenda] = useState('');
  const [sendInviteEmail, setSendInviteEmail] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [lastPreview, setLastPreview] = useState<GeneratedMeetingInvitation | null>(null);
  const [followupDrafts, setFollowupDrafts] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<Record<string, string | null>>({});

  const load = useCallback(async () => {
    const res = await adminFetch('/api/internal/os?action=meetings');
    if (res.ok) setMeetings(((await res.json()) as { items: MeetingRecord[] }).items || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleScheduleAndSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string | null> = {
      title: validateRequiredText(title, 'o título da reunião', lang),
      date: validateRequiredDate(date, 'a data da reunião', lang),
      time: validateRequiredText(time, 'o horário da reunião', lang),
      clientName: sendInviteEmail ? validateRequiredText(clientName, 'o nome do participante', lang) : null,
      clientEmail: validateEmail(clientEmail, lang, sendInviteEmail),
      ccEmail: validateEmail(ccEmail, lang, false),
    };
    setErrors(nextErrors);
    if (hasValidationErrors(nextErrors)) {
      const firstErr = Object.values(nextErrors).find(Boolean) || undefined;
      toast.warning(getValidationSummaryTitle(lang), firstErr);
      return;
    }

    setSubmitting(true);
    try {
      const scheduledIso = new Date(`${date}T${time}:00`).toISOString();
      let generated: GeneratedMeetingInvitation | null = null;

      if (sendInviteEmail) {
        generated = MeetingInvitationHtmlRenderer.build(
          {
            clientName: clientName.trim(),
            clientEmail: clientEmail.trim(),
            ccEmail: ccEmail.trim(),
            subject: title.trim(),
            date,
            time,
            agenda: agenda.trim() || t('meetings.default_agenda'),
            meetingType,
            location: location.trim() || (meetingType === 'online' ? 'Google Meet / Link a confirmar' : 'Presencial'),
            buttonColor: 'var(--accent-primary)',
            accentColor: 'var(--accent-primary)',
          },
          {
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
          },
        );
        setLastPreview(generated);

        const inviteRes = await adminFetch('/api/send-invite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: clientEmail.trim(),
            cc: ccEmail.trim() || undefined,
            subject: generated.emailSubject,
            html: generated.htmlEmail,
          }),
        });
        const inviteData = await inviteRes.json().catch(() => ({}));
        if (!inviteRes.ok) {
          toast.error('Falha ao enviar convite', inviteData?.error || 'Verifique a configuração do Resend.');
          return;
        }
      }

      const meetingAgenda = [
        agenda.trim(),
        clientName.trim() ? `Participante: ${clientName.trim()}${clientEmail.trim() ? ` (${clientEmail.trim()})` : ''}` : '',
        location.trim() ? `Local/Link: ${location.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const createRes = await adminFetch('/api/internal/os?action=meeting-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          scheduledAt: scheduledIso,
          agenda: meetingAgenda,
        }),
      });
      const createData = await createRes.json().catch(() => ({}));
      if (!createRes.ok) {
        toast.error(
          'Convite enviado, mas erro ao registrar reunião',
          createData?.error || 'Tente registrar manualmente.',
        );
        return;
      }

      toast.success(
        sendInviteEmail ? 'Convite enviado e reunião registrada' : 'Reunião registrada',
        `${title.trim()} agendada para ${date} às ${time}.`,
      );
      setTitle('');
      setClientName('');
      setClientEmail('');
      setCcEmail('');
      setLocation('');
      setAgenda('');
      await load();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPreviewHtml = async () => {
    if (!lastPreview) return;
    try {
      await navigator.clipboard.writeText(lastPreview.htmlEmail);
      toast.success('HTML do convite copiado');
    } catch {
      toast.error('Não foi possível copiar o HTML');
    }
  };

  const handleFollowupTask = async (meetingId: number) => {
    const text = (followupDrafts[meetingId] || '').trim();
    if (!text) return;
    const res = await adminFetch('/api/internal/os?action=meeting-followup-task', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ meetingId, title: text }),
    });
    if (res.ok) {
      toast.success('Tarefa de follow-up criada', text);
      setFollowupDrafts((prev) => ({ ...prev, [meetingId]: '' }));
      void load();
    } else {
      toast.error('Erro ao criar tarefa de follow-up');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          Reuniões & Convites
        </h1>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Agende reuniões, envie convites profissionais por e-mail (via contact@yesode.com) e registre pautas e follow-ups no mesmo fluxo.
        </p>
      </div>

      <form
        noValidate
        onSubmit={handleScheduleAndSend}
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '12px',
          padding: '1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Calendar size={16} color="var(--accent-primary)" />
            Agendar Reunião & Enviar Convite
          </h2>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={sendInviteEmail}
              onChange={(e) => setSendInviteEmail(e.target.checked)}
            />
            <Mail size={14} color="var(--accent-primary)" />
            Enviar convite por e-mail ao registrar
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.65rem' }}>
          <div>
            <input
              value={title}
              onChange={(e) => { setTitle(e.target.value); if (errors.title) setErrors((p) => ({ ...p, title: null })); }}
              placeholder="Título / Assunto da reunião *"
              style={{ ...inputStyle, width: '100%', borderColor: errors.title ? 'var(--color-danger)' : 'var(--border-strong)' }}
            />
            <FieldError message={errors.title} />
          </div>
          <div>
            <input
              type="date"
              value={date}
              onChange={(e) => { setDate(e.target.value); if (errors.date) setErrors((p) => ({ ...p, date: null })); }}
              style={{ ...inputStyle, width: '100%', borderColor: errors.date ? 'var(--color-danger)' : 'var(--border-strong)' }}
            />
            <FieldError message={errors.date} />
          </div>
          <div>
            <input
              type="time"
              value={time}
              onChange={(e) => { setTime(e.target.value); if (errors.time) setErrors((p) => ({ ...p, time: null })); }}
              style={{ ...inputStyle, width: '100%', borderColor: errors.time ? 'var(--color-danger)' : 'var(--border-strong)' }}
            />
            <FieldError message={errors.time} />
          </div>
          <select
            value={meetingType}
            onChange={(e) => setMeetingType(e.target.value as 'online' | 'in_person')}
            style={inputStyle}
          >
            <option value="online">Reunião Online</option>
            <option value="in_person">Reunião Presencial</option>
          </select>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.65rem' }}>
          <div>
            <input
              value={clientName}
              onChange={(e) => { setClientName(e.target.value); if (errors.clientName) setErrors((p) => ({ ...p, clientName: null })); }}
              placeholder={sendInviteEmail ? 'Nome do participante *' : 'Participante (opcional)'}
              style={{ ...inputStyle, width: '100%', borderColor: errors.clientName ? 'var(--color-danger)' : 'var(--border-strong)' }}
            />
            <FieldError message={errors.clientName} />
          </div>
          <div>
            <input
              type="email"
              value={clientEmail}
              onChange={(e) => { const v = e.target.value; setClientEmail(v); setErrors((p) => ({ ...p, clientEmail: validateEmail(v, lang, sendInviteEmail) })); }}
              onBlur={() => setErrors((p) => ({ ...p, clientEmail: validateEmail(clientEmail, lang, sendInviteEmail) }))}
              placeholder={sendInviteEmail ? 'E-mail do participante *' : 'E-mail (opcional)'}
              style={{ ...inputStyle, width: '100%', borderColor: errors.clientEmail ? 'var(--color-danger)' : 'var(--border-strong)' }}
            />
            <FieldError message={errors.clientEmail} />
          </div>
          <div>
            <input
              type="email"
              value={ccEmail}
              onChange={(e) => { const v = e.target.value; setCcEmail(v); setErrors((p) => ({ ...p, ccEmail: validateEmail(v, lang, false) })); }}
              onBlur={() => setErrors((p) => ({ ...p, ccEmail: validateEmail(ccEmail, lang, false) }))}
              placeholder="CC (opcional)"
              style={{ ...inputStyle, width: '100%', borderColor: errors.ccEmail ? 'var(--color-danger)' : 'var(--border-strong)' }}
            />
            <FieldError message={errors.ccEmail} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {meetingType === 'online' ? <Video size={14} color="var(--text-muted)" /> : <MapPin size={14} color="var(--text-muted)" />}
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={meetingType === 'online' ? 'Link da chamada (Google Meet / Zoom)' : 'Endereço da reunião'}
              style={{ ...inputStyle, flex: 1 }}
            />
          </div>
        </div>

        <textarea
          value={agenda}
          onChange={(e) => setAgenda(e.target.value)}
          placeholder="Pauta e objetivos da reunião..."
          rows={2}
          style={{ ...inputStyle, resize: 'vertical' }}
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            {sendInviteEmail
              ? 'Ao confirmar, o convite será enviado e a reunião será salva automaticamente na lista abaixo.'
              : 'Apenas registra a reunião internamente sem disparar e-mail.'}
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {lastPreview && (
              <button
                type="button"
                onClick={() => void handleCopyPreviewHtml()}
                style={{ padding: '0.5rem 0.85rem', borderRadius: '8px', border: '1px solid var(--border-strong)', background: 'transparent', color: 'var(--text-secondary)', fontSize: '0.82rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <Copy size={14} /> Copiar Último HTML
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '0.5rem 1rem',
                borderRadius: '8px',
                border: 'none',
                background: 'var(--accent-primary)',
                color: '#fff',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: submitting ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}
            >
              {sendInviteEmail ? <Send size={14} /> : <Plus size={14} />}
              {submitting
                ? 'Processando...'
                : sendInviteEmail
                ? 'Agendar & Enviar Convite'
                : 'Registrar Reunião'}
            </button>
          </div>
        </div>
      </form>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
        <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <CheckCircle2 size={16} color="var(--color-success)" />
          Reuniões Registradas ({meetings.length})
        </h2>
        {meetings.length === 0 ? (
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            Nenhuma reunião registrada ainda. Use o formulário acima para agendar e enviar o primeiro convite.
          </div>
        ) : (
          meetings.map((m) => (
            <div key={m.id} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.95rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{m.title}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
                  {new Date(m.scheduledAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} · {m.status}
                </div>
              </div>
              {m.agenda && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                  {m.agenda}
                </div>
              )}
              <div style={{ marginTop: '0.6rem', display: 'flex', gap: '0.45rem' }}>
                <input
                  value={followupDrafts[m.id] || ''}
                  onChange={(e) => setFollowupDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))}
                  placeholder="Novo follow-up → virar tarefa..."
                  style={{ ...inputStyle, flex: 1 }}
                />
                <button
                  type="button"
                  onClick={() => void handleFollowupTask(m.id)}
                  style={{ padding: '0.4rem 0.75rem', borderRadius: '6px', border: '1px solid var(--border-strong)', background: 'transparent', color: 'var(--accent-primary)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Criar Tarefa
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

const inputStyle: React.CSSProperties = {
  padding: '0.48rem 0.65rem',
  borderRadius: '6px',
  border: '1px solid var(--border-strong)',
  background: 'var(--bg-elevated)',
  color: 'var(--text-primary)',
  fontSize: '0.83rem',
};
