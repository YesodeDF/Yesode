import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { adminFetch } from '@/auth/adminFetch';
import { MeetingInvitePage } from './MeetingInvitePage';
import type { MeetingRecord } from '../MeetingsRepository';

export const MeetingsPage: React.FC = () => {
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [title, setTitle] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [agenda, setAgenda] = useState('');
  const [followupText, setFollowupText] = useState('');

  const load = useCallback(async () => {
    const res = await adminFetch('/api/internal/os?action=meetings');
    if (res.ok) setMeetings(((await res.json()) as { items: MeetingRecord[] }).items || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !scheduledAt) return;
    await adminFetch('/api/internal/os?action=meeting-create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, scheduledAt: new Date(scheduledAt).toISOString(), agenda }),
    });
    setTitle('');
    setAgenda('');
    void load();
  };

  const handleFollowupTask = async (meetingId: number) => {
    if (!followupText.trim()) return;
    await adminFetch('/api/internal/os?action=meeting-followup-task', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ meetingId, title: followupText }),
    });
    setFollowupText('');
    void load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#f8fafc' }}>
          Reuniões & Follow-ups
        </h1>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: '#94a3b8' }}>
          Registro de pautas, decisões e conversão de follow-ups em tarefas, integrado ao envio de convites.
        </p>
      </div>

      <form onSubmit={handleCreate} style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '10px', padding: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título da reunião" required style={inputStyle} />
        <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} required style={inputStyle} />
        <input value={agenda} onChange={(e) => setAgenda(e.target.value)} placeholder="Pauta..." style={{ ...inputStyle, flex: 1 }} />
        <button type="submit" style={{ padding: '0.45rem 0.85rem', borderRadius: '6px', border: 'none', background: '#0284c7', color: '#fff', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Plus size={14} /> Registrar Reunião
        </button>
      </form>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {meetings.map((m) => (
          <div key={m.id} style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: '10px', padding: '0.9rem' }}>
            <div style={{ fontWeight: 600, color: '#f8fafc' }}>{m.title}</div>
            <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
              {new Date(m.scheduledAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} · {m.status}
            </div>
            <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.4rem' }}>
              <input
                value={followupText}
                onChange={(e) => setFollowupText(e.target.value)}
                placeholder="Novo follow-up → virar tarefa..."
                style={{ ...inputStyle, flex: 1 }}
              />
              <button type="button" onClick={() => void handleFollowupTask(m.id)} style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid #334155', background: 'transparent', color: '#38bdf8', fontSize: '0.78rem', cursor: 'pointer' }}>
                Criar Tarefa
              </button>
            </div>
          </div>
        ))}
      </div>

      <MeetingInvitePage />
    </div>
  );
};

const inputStyle: React.CSSProperties = {
  padding: '0.45rem 0.65rem',
  borderRadius: '6px',
  border: '1px solid #334155',
  background: '#0b1120',
  color: '#f8fafc',
  fontSize: '0.82rem',
};
