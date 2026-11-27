import React, { useState } from 'react';
import { Mail, Save, Send } from 'lucide-react';
import type { ObservatorySettingsRecord } from '../MonitoringTypes';

interface SettingsTabProps {
  settings: ObservatorySettingsRecord;
  onSaveSettings: (patch: Partial<Omit<ObservatorySettingsRecord, 'id' | 'updatedAt'>>) => Promise<void>;
  onSendTestEmail: (recipients: string[]) => Promise<{ ok: boolean; message: string }>;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onSaveSettings,
  onSendTestEmail,
}) => {
  const [recipientsText, setRecipientsText] = useState(settings.alertRecipients.join(', '));
  const [cooldownMinutes, setCooldownMinutes] = useState(settings.cooldownMinutes);
  const [dailyEmailBudget, setDailyEmailBudget] = useState(settings.dailyEmailBudget);
  const [httpLatencyWarnMs, setHttpLatencyWarnMs] = useState(settings.httpLatencyWarnMs);
  const [httpLatencyCritMs, setHttpLatencyCritMs] = useState(settings.httpLatencyCritMs);
  const [dbLatencyWarnMs, setDbLatencyWarnMs] = useState(settings.dbLatencyWarnMs);
  const [dbLatencyCritMs, setDbLatencyCritMs] = useState(settings.dbLatencyCritMs);
  const [schedulerStaleMinutes, setSchedulerStaleMinutes] = useState(settings.schedulerStaleMinutes);
  const [rawRetentionDays, setRawRetentionDays] = useState(settings.rawRetentionDays);
  const [weeklyReportEnabled, setWeeklyReportEnabled] = useState(settings.weeklyReportEnabled);

  const [isSaving, setIsSaving] = useState(false);
  const [isTestingEmail, setIsTestingEmail] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const parseRecipients = () =>
    recipientsText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.includes('@'));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const alertRecipients = parseRecipients();
    if (alertRecipients.length === 0) {
      setFeedback({ ok: false, text: 'Informe ao menos um e-mail destinatário válido.' });
      return;
    }
    setIsSaving(true);
    setFeedback(null);
    try {
      await onSaveSettings({
        alertRecipients,
        cooldownMinutes,
        dailyEmailBudget,
        httpLatencyWarnMs,
        httpLatencyCritMs,
        dbLatencyWarnMs,
        dbLatencyCritMs,
        schedulerStaleMinutes,
        rawRetentionDays,
        weeklyReportEnabled,
      });
      setFeedback({ ok: true, text: 'Configurações salvas no banco central.' });
    } catch (err: unknown) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Falha ao salvar configurações.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestEmail = async () => {
    const recipients = parseRecipients();
    if (recipients.length === 0) {
      setFeedback({ ok: false, text: 'Informe um destinatário válido para o teste.' });
      return;
    }
    setIsTestingEmail(true);
    setFeedback(null);
    try {
      const res = await onSendTestEmail(recipients);
      setFeedback({ ok: res.ok, text: res.message });
    } finally {
      setIsTestingEmail(false);
    }
  };

  return (
    <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ backgroundColor: '#12141A', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '16px', padding: '1.4rem', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Mail size={18} color="#C4A962" /> Alertas, Limiares & Retenção
            </h2>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: '#9CA3AF' }}>
              Remetente fixado no Resend: <strong style={{ color: '#E5E7EB' }}>Yesode Monitor &lt;alerts@yesode.com&gt;</strong> (sem alterar registros MX).
            </p>
          </div>
          <button
            type="button"
            onClick={handleTestEmail}
            disabled={isTestingEmail}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderRadius: '10px',
              border: '1px solid rgba(196, 169, 98, 0.45)',
              backgroundColor: 'rgba(196, 169, 98, 0.14)',
              color: '#C4A962',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <Send size={14} /> {isTestingEmail ? 'Enviando Teste...' : 'Enviar E-mail de Teste'}
          </button>
        </div>

        <label style={labelStyle}>
          Destinatários de Alerta (separados por vírgula)
          <input
            type="text"
            value={recipientsText}
            onChange={(e) => setRecipientsText(e.target.value)}
            style={inputStyle}
            placeholder="filipe.nogueira@yesode.com"
          />
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
          <NumberField label="Cooldown Anti-Spam (min)" value={cooldownMinutes} min={5} max={1440} onChange={setCooldownMinutes} />
          <NumberField label="Teto Diário E-mails Resend" value={dailyEmailBudget} min={1} max={80} onChange={setDailyEmailBudget} />
          <NumberField label="Janela Agendador Inativo (min)" value={schedulerStaleMinutes} min={35} max={1440} onChange={setSchedulerStaleMinutes} />
          <NumberField label="Retenção Dados Brutos (dias)" value={rawRetentionDays} min={7} max={90} onChange={setRawRetentionDays} />
          <NumberField label="HTTP Warn (ms)" value={httpLatencyWarnMs} min={200} max={15000} onChange={setHttpLatencyWarnMs} />
          <NumberField label="HTTP Crítico (ms)" value={httpLatencyCritMs} min={500} max={30000} onChange={setHttpLatencyCritMs} />
          <NumberField label="DB Warn (ms)" value={dbLatencyWarnMs} min={100} max={10000} onChange={setDbLatencyWarnMs} />
          <NumberField label="DB Crítico (ms)" value={dbLatencyCritMs} min={300} max={20000} onChange={setDbLatencyCritMs} />
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.86rem', color: '#E5E7EB', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={weeklyReportEnabled}
            onChange={(e) => setWeeklyReportEnabled(e.target.checked)}
          />
          Habilitar resumo operacional semanal (se dentro da cota gratuita Resend)
        </label>

        {feedback && (
          <div
            style={{
              padding: '0.75rem 1rem',
              borderRadius: '10px',
              backgroundColor: feedback.ok ? 'rgba(52, 211, 153, 0.12)' : 'rgba(248, 113, 113, 0.12)',
              border: `1px solid ${feedback.ok ? 'rgba(52, 211, 153, 0.35)' : 'rgba(248, 113, 113, 0.35)'}`,
              color: feedback.ok ? '#34D399' : '#FCA5A5',
              fontSize: '0.84rem',
            }}
          >
            {feedback.text}
          </div>
        )}

        <div>
          <button
            type="submit"
            disabled={isSaving}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.7rem 1.3rem',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #C4A962 0%, #E0C277 100%)',
              color: '#0A0F1C',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
            }}
          >
            <Save size={16} /> {isSaving ? 'Salvando...' : 'Salvar Configurações'}
          </button>
        </div>
      </div>
    </form>
  );
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.4rem',
  fontSize: '0.82rem',
  color: '#D1D5DB',
  fontWeight: 600,
};

const inputStyle: React.CSSProperties = {
  backgroundColor: '#08090C',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: '8px',
  padding: '0.6rem 0.85rem',
  color: '#FFFFFF',
  fontSize: '0.88rem',
};

const NumberField: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}> = ({ label, value, min, max, onChange }) => (
  <label style={labelStyle}>
    {label}
    <input
      type="number"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      style={inputStyle}
    />
  </label>
);
