import React, { useState } from 'react';
import { KeyRound, Mail, Save, Send, UserPlus, Users } from 'lucide-react';
import { formatDateTimeBr, type AdminUserPublicSummary, type ObservatorySettingsRecord } from '../MonitoringTypes';

interface SettingsTabProps {
  settings: ObservatorySettingsRecord;
  adminUsers: AdminUserPublicSummary[];
  currentUserEmail: string;
  onSaveSettings: (patch: Partial<Omit<ObservatorySettingsRecord, 'id' | 'updatedAt'>>) => Promise<void>;
  onSendTestEmail: (recipients: string[]) => Promise<{ ok: boolean; message: string }>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onCreateAdminUser: (email: string, password: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onResetAdminPassword: (adminId: number, newPassword: string) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onToggleAdminActive: (adminId: number, isActive: boolean) => Promise<{ ok: boolean; error?: string }>;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  adminUsers,
  currentUserEmail,
  onSaveSettings,
  onSendTestEmail,
  onChangePassword,
  onCreateAdminUser,
  onResetAdminPassword,
  onToggleAdminActive,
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

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [newAdminEmail, setNewAdminEmail] = useState('davi.ribeiro@yesode.com');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [isCreatingAdmin, setIsCreatingAdmin] = useState(false);
  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetTargetPassword, setResetTargetPassword] = useState('');
  const [usersFeedback, setUsersFeedback] = useState<{ ok: boolean; text: string } | null>(null);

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

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (!currentPassword.trim() || !newPassword.trim()) {
      setPasswordFeedback({ ok: false, text: 'Preencha a senha atual e a nova senha.' });
      return;
    }
    if (newPassword.trim() !== confirmNewPassword.trim()) {
      setPasswordFeedback({ ok: false, text: 'A confirmação da nova senha não confere.' });
      return;
    }
    setIsChangingPassword(true);
    try {
      const res = await onChangePassword(currentPassword, newPassword);
      if (res.ok) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setPasswordFeedback({
          ok: true,
          text: res.message || 'Senha atualizada no Neon com sucesso.',
        });
      } else {
        setPasswordFeedback({
          ok: false,
          text: res.error || 'Falha ao atualizar a senha no Neon.',
        });
      }
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsersFeedback(null);
    if (!newAdminEmail.trim() || !newAdminPass.trim()) {
      setUsersFeedback({ ok: false, text: 'Informe o e-mail e a senha do novo operador.' });
      return;
    }
    setIsCreatingAdmin(true);
    try {
      const res = await onCreateAdminUser(newAdminEmail, newAdminPass);
      if (res.ok) {
        setNewAdminPass('');
        setUsersFeedback({ ok: true, text: res.message || 'Operador criado no Neon.' });
      } else {
        setUsersFeedback({ ok: false, text: res.error || 'Falha ao criar operador.' });
      }
    } finally {
      setIsCreatingAdmin(false);
    }
  };

  const handleConfirmReset = async (adminId: number) => {
    setUsersFeedback(null);
    if (!resetTargetPassword.trim()) {
      setUsersFeedback({ ok: false, text: 'Digite a nova senha para redefinir.' });
      return;
    }
    const res = await onResetAdminPassword(adminId, resetTargetPassword);
    if (res.ok) {
      setResetTargetId(null);
      setResetTargetPassword('');
      setUsersFeedback({ ok: true, text: res.message || 'Senha redefinida no Neon.' });
    } else {
      setUsersFeedback({ ok: false, text: res.error || 'Falha ao redefinir senha.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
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

    <form
      onSubmit={handlePasswordChange}
      style={{
        backgroundColor: '#12141A',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '16px',
        padding: '1.4rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      <div>
        <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <KeyRound size={18} color="#C4A962" /> Segurança & Credenciais (Neon DB)
        </h2>
        <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: '#9CA3AF' }}>
          A senha do painel é armazenada com hash <strong style={{ color: '#E5E7EB' }}>scrypt</strong> no Neon Postgres. Alterar a senha revoga sessões antigas imediatamente.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        <label style={labelStyle}>
          Senha Atual
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            style={inputStyle}
            placeholder="••••••••••"
          />
        </label>
        <label style={labelStyle}>
          Nova Senha (mín. 10 caracteres)
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            style={inputStyle}
            placeholder="Letras + números/símbolos"
          />
        </label>
        <label style={labelStyle}>
          Confirmar Nova Senha
          <input
            type="password"
            value={confirmNewPassword}
            onChange={(e) => setConfirmNewPassword(e.target.value)}
            style={inputStyle}
            placeholder="Repita a nova senha"
          />
        </label>
      </div>

      {passwordFeedback && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: '10px',
            backgroundColor: passwordFeedback.ok ? 'rgba(52, 211, 153, 0.12)' : 'rgba(248, 113, 113, 0.12)',
            border: `1px solid ${passwordFeedback.ok ? 'rgba(52, 211, 153, 0.35)' : 'rgba(248, 113, 113, 0.35)'}`,
            color: passwordFeedback.ok ? '#34D399' : '#FCA5A5',
            fontSize: '0.84rem',
          }}
        >
          {passwordFeedback.text}
        </div>
      )}

      <div>
        <button
          type="submit"
          disabled={isChangingPassword}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 1.2rem',
            borderRadius: '10px',
            border: '1px solid rgba(196, 169, 98, 0.45)',
            backgroundColor: 'rgba(196, 169, 98, 0.14)',
            color: '#C4A962',
            fontWeight: 700,
            fontSize: '0.86rem',
            cursor: isChangingPassword ? 'not-allowed' : 'pointer',
          }}
        >
          <KeyRound size={15} /> {isChangingPassword ? 'Atualizando no Neon...' : 'Atualizar Senha no Neon'}
        </button>
      </div>
    </form>

    <div
      style={{
        backgroundColor: '#12141A',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '16px',
        padding: '1.4rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.1rem',
      }}
    >
      <div>
        <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Users size={18} color="#C4A962" /> Operadores no Neon DB
        </h2>
        <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: '#9CA3AF' }}>
          Gerencie contas administrativas autorizadas (ex.: <strong style={{ color: '#E5E7EB' }}>filipe.nogueira@yesode.com</strong> e <strong style={{ color: '#E5E7EB' }}>davi.ribeiro@yesode.com</strong>).
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {adminUsers.map((u) => {
          const isSelf = currentUserEmail.toLowerCase() === u.email.toLowerCase();
          return (
            <div
              key={u.id}
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '12px',
                backgroundColor: '#08090C',
                border: '1px solid rgba(255,255,255,0.08)',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, color: '#FFFFFF', fontSize: '0.9rem' }}>
                  <span>{u.email}</span>
                  {isSelf && (
                    <span style={{ fontSize: '0.7rem', padding: '0.12rem 0.45rem', borderRadius: '999px', backgroundColor: 'rgba(196, 169, 98, 0.16)', color: '#C4A962' }}>
                      você
                    </span>
                  )}
                  <span style={{ fontSize: '0.7rem', padding: '0.12rem 0.45rem', borderRadius: '999px', backgroundColor: u.isActive ? 'rgba(52, 211, 153, 0.14)' : 'rgba(248, 113, 113, 0.14)', color: u.isActive ? '#34D399' : '#FCA5A5' }}>
                    {u.isActive ? 'Ativo' : 'Inativo'}
                  </span>
                </div>
                <div style={{ fontSize: '0.76rem', color: '#9CA3AF', marginTop: '0.2rem' }}>
                  Último login: {formatDateTimeBr(u.lastLoginAt)} · Senha atualizada: {formatDateTimeBr(u.passwordUpdatedAt)}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                {resetTargetId === u.id ? (
                  <>
                    <input
                      type="password"
                      value={resetTargetPassword}
                      onChange={(e) => setResetTargetPassword(e.target.value)}
                      placeholder="Nova senha (mín. 10)"
                      style={{ ...inputStyle, padding: '0.4rem 0.65rem', fontSize: '0.8rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => handleConfirmReset(u.id)}
                      style={{ padding: '0.42rem 0.7rem', borderRadius: '8px', border: 'none', backgroundColor: '#C4A962', color: '#0A0F1C', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
                    >
                      Salvar
                    </button>
                    <button
                      type="button"
                      onClick={() => { setResetTargetId(null); setResetTargetPassword(''); }}
                      style={{ padding: '0.42rem 0.65rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', backgroundColor: 'transparent', color: '#9CA3AF', fontSize: '0.78rem', cursor: 'pointer' }}
                    >
                      Cancelar
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => { setResetTargetId(u.id); setResetTargetPassword(''); }}
                      style={{ padding: '0.42rem 0.75rem', borderRadius: '8px', border: '1px solid rgba(196, 169, 98, 0.35)', backgroundColor: 'rgba(196, 169, 98, 0.1)', color: '#C4A962', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                    >
                      Redefinir Senha
                    </button>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => onToggleAdminActive(u.id, !u.isActive)}
                        style={{ padding: '0.42rem 0.75rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.14)', backgroundColor: 'transparent', color: u.isActive ? '#FCA5A5' : '#34D399', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        {u.isActive ? 'Desativar' : 'Ativar'}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleCreateAdmin} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem', alignItems: 'end', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '1rem' }}>
        <label style={labelStyle}>
          Novo Operador (E-mail)
          <input
            type="email"
            value={newAdminEmail}
            onChange={(e) => setNewAdminEmail(e.target.value)}
            style={inputStyle}
            placeholder="davi.ribeiro@yesode.com"
          />
        </label>
        <label style={labelStyle}>
          Senha Inicial (mín. 10 chars)
          <input
            type="password"
            value={newAdminPass}
            onChange={(e) => setNewAdminPass(e.target.value)}
            style={inputStyle}
            placeholder="Letras + números/símbolos"
          />
        </label>
        <div>
          <button
            type="submit"
            disabled={isCreatingAdmin}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.62rem 1.05rem',
              borderRadius: '10px',
              border: '1px solid rgba(196, 169, 98, 0.45)',
              backgroundColor: 'rgba(196, 169, 98, 0.14)',
              color: '#C4A962',
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: isCreatingAdmin ? 'not-allowed' : 'pointer',
            }}
          >
            <UserPlus size={15} /> {isCreatingAdmin ? 'Criando...' : 'Adicionar Operador'}
          </button>
        </div>
      </form>

      {usersFeedback && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: '10px',
            backgroundColor: usersFeedback.ok ? 'rgba(52, 211, 153, 0.12)' : 'rgba(248, 113, 113, 0.12)',
            border: `1px solid ${usersFeedback.ok ? 'rgba(52, 211, 153, 0.35)' : 'rgba(248, 113, 113, 0.35)'}`,
            color: usersFeedback.ok ? '#34D399' : '#FCA5A5',
            fontSize: '0.84rem',
          }}
        >
          {usersFeedback.text}
        </div>
      )}
    </div>
    </div>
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
