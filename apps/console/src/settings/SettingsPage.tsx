import React, { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '@/auth/adminFetch';
import type { AuditLogRow } from '../audit/AuditLogService';
import type { CompanySettings, UserRoleAssignment } from './SettingsRepository';

export const SettingsPage: React.FC = () => {
  const [company, setCompany] = useState<CompanySettings | null>(null);
  const [users, setUsers] = useState<UserRoleAssignment[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [role, setRole] = useState<string>('viewer');
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [sRes, aRes] = await Promise.all([
      adminFetch('/api/internal/os?action=settings'),
      adminFetch('/api/internal/os?action=audit-logs'),
    ]);
    if (sRes.ok) {
      const json = await sRes.json();
      setCompany(json.company);
      setUsers(json.users || []);
      setRole(json.role || 'viewer');
    }
    if (aRes.ok) {
      setLogs(((await aRes.json()) as { items: AuditLogRow[] }).items || []);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const changeUserRole = async (adminUserId: number, nextRole: string) => {
    const res = await adminFetch('/api/internal/os?action=settings-role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminUserId, role: nextRole }),
    });
    const json = await res.json().catch(() => ({}));
    setFeedback(res.ok ? 'Papel atualizado.' : json?.error || 'Sem permissão.');
    void load();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div>
        <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          Configurações & Auditoria
        </h1>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Seu papel atual: <strong>{role}</strong> · Governança de acessos e trilha de auditoria.
        </p>
      </div>
      {feedback && <div style={{ color: 'var(--accent-primary)', fontSize: '0.84rem' }}>{feedback}</div>}

      {company && (
        <div style={panelStyle}>
          <h2 style={h2Style}>Empresa</h2>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            {company.companyName} · CNPJ: {company.taxId} · Moeda padrão: {company.defaultCurrency} ({company.timezone})
          </div>
        </div>
      )}

      {users.length > 0 && (
        <div style={panelStyle}>
          <h2 style={h2Style}>Usuários & Papéis</h2>
          {users.map((u) => (
            <div key={u.adminUserId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.45rem 0', borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ color: 'var(--text-primary)', fontSize: '0.84rem' }}>{u.email}</span>
              <select
                value={u.role}
                disabled={role !== 'owner'}
                onChange={(e) => void changeUserRole(u.adminUserId, e.target.value)}
                style={{ padding: '0.3rem 0.5rem', borderRadius: '6px', background: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-strong)' }}
              >
                <option value="owner">owner</option>
                <option value="admin">admin</option>
                <option value="member">member</option>
                <option value="viewer">viewer</option>
              </select>
            </div>
          ))}
        </div>
      )}

      {logs.length > 0 && (
        <div style={panelStyle}>
          <h2 style={h2Style}>Trilha de Auditoria (Últimas ações)</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '280px', overflowY: 'auto' }}>
            {logs.map((l) => (
              <div key={l.id} style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>{l.entityType}#{l.entityId}</strong> [{l.action}] por {l.actorEmail || 'sistema'} · {l.createdAt}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const panelStyle: React.CSSProperties = { background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '12px', padding: '1rem' };
const h2Style: React.CSSProperties = { margin: '0 0 0.65rem', fontSize: '0.95rem', color: 'var(--text-primary)' };
