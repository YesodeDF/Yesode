import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bug,
  LayoutDashboard,
  RefreshCw,
  Server,
  Settings,
} from 'lucide-react';
import type {
  AdminUserPublicSummary,
  AnalyticsSummaryResponse,
  ErrorGroupRecord,
  ErrorInvestigationStatus,
  ErrorOccurrenceRecord,
  MonitoringTabId,
  ObservatoryOverviewPayload,
  ObservatorySettingsRecord,
  ServiceSlug,
} from './MonitoringTypes';
import { useAuth } from '@shared/context/AuthContext';
import { adminFetch } from '@shared/utils/adminFetch';
import { OverviewTab } from './tabs/OverviewTab';
import { ServicesHealthTab } from './tabs/ServicesHealthTab';
import { AnalyticsTab } from './tabs/AnalyticsTab';
import { BugsTab } from './tabs/BugsTab';
import { IncidentsTab } from './tabs/IncidentsTab';
import { SettingsTab } from './tabs/SettingsTab';

export const MonitoringPage: React.FC = () => {
  const { changePassword, currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<MonitoringTabId>('overview');
  const [overview, setOverview] = useState<ObservatoryOverviewPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isCheckingNow, setIsCheckingNow] = useState(false);

  // Analytics state
  const [analytics, setAnalytics] = useState<AnalyticsSummaryResponse | null>(null);
  const [periodDays, setPeriodDays] = useState(30);
  const [analyticsService, setAnalyticsService] = useState<ServiceSlug | 'all'>('all');
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);

  // Bugs state
  const [errorGroups, setErrorGroups] = useState<ErrorGroupRecord[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<{
    group: ErrorGroupRecord;
    occurrences: ErrorOccurrenceRecord[];
  } | null>(null);
  const [bugService, setBugService] = useState<ServiceSlug | 'all'>('all');
  const [bugStatus, setBugStatus] = useState<ErrorInvestigationStatus | 'all'>('all');
  const [bugSeverity, setBugSeverity] = useState<string>('all');
  const [adminUsers, setAdminUsers] = useState<AdminUserPublicSummary[]>([]);

  const fetchOverview = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await adminFetch('/api/observatory/admin?action=overview', {
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      setOverview(data);
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Não foi possível carregar o Observatory.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchAnalytics = useCallback(async (days: number, svc: ServiceSlug | 'all') => {
    setIsLoadingAnalytics(true);
    try {
      const params = new URLSearchParams({ action: 'analytics', days: String(days) });
      if (svc !== 'all') params.set('service', svc);
      const res = await fetch(`/api/observatory/admin?${params.toString()}`, {
        credentials: 'include',
      });
      if (res.ok) {
        setAnalytics(await res.json());
      }
    } finally {
      setIsLoadingAnalytics(false);
    }
  }, []);

  const fetchErrors = useCallback(
    async (svc: ServiceSlug | 'all', status: ErrorInvestigationStatus | 'all', sev: string) => {
      const params = new URLSearchParams({ action: 'error-groups' });
      if (svc !== 'all') params.set('service', svc);
      if (status !== 'all') params.set('status', status);
      if (sev !== 'all') params.set('severity', sev);
      const res = await fetch(`/api/observatory/admin?${params.toString()}`, {
        credentials: 'include',
      });
      if (res.ok) {
        const data = await res.json();
        setErrorGroups(data.groups || []);
      }
    },
    []
  );

  const fetchAdminUsers = useCallback(async () => {
    const res = await adminFetch('/api/observatory/admin?action=admin-users', {
      credentials: 'include',
    });
    if (res.ok) {
      const data = await res.json();
      setAdminUsers(Array.isArray(data?.users) ? data.users : []);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (activeTab === 'analytics') {
      fetchAnalytics(periodDays, analyticsService);
    } else if (activeTab === 'bugs') {
      fetchErrors(bugService, bugStatus, bugSeverity);
    } else if (activeTab === 'settings') {
      fetchAdminUsers();
    }
  }, [activeTab, periodDays, analyticsService, bugService, bugStatus, bugSeverity, fetchAnalytics, fetchErrors, fetchAdminUsers]);

  const handleRunManualCheck = async () => {
    setIsCheckingNow(true);
    try {
      await adminFetch('/api/observatory/admin?action=run-manual-check', {
        method: 'POST',
        credentials: 'include',
      });
      await fetchOverview();
    } finally {
      setIsCheckingNow(false);
    }
  };

  const handleAcknowledgeIncident = async (incidentId: number) => {
    await adminFetch('/api/observatory/admin?action=acknowledge-incident', {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ incidentId }),
    });
    await fetchOverview();
  };

  const handleSelectErrorGroup = async (groupId: number) => {
    const res = await fetch(`/api/observatory/admin?action=error-detail&groupId=${groupId}`, {
      credentials: 'include',
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.group) {
        setSelectedDetail(data);
      }
    }
  };

  const handleUpdateErrorStatus = async (groupId: number, status: ErrorInvestigationStatus) => {
    await adminFetch('/api/observatory/admin?action=update-error-status', {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groupId, status }),
    });
    await fetchErrors(bugService, bugStatus, bugSeverity);
    await handleSelectErrorGroup(groupId);
    await fetchOverview();
  };

  const handleSaveSettings = async (
    patch: Partial<Omit<ObservatorySettingsRecord, 'id' | 'updatedAt'>>
  ) => {
    const res = await adminFetch('/api/observatory/admin?action=update-settings', {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || 'Falha ao salvar');
    await fetchOverview();
  };

  const handleSendTestEmail = async (recipients: string[]) => {
    const res = await adminFetch('/api/observatory/admin?action=send-test-email', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipients }),
    });
    const data = await res.json();
    await fetchOverview();
    if (data?.ok) {
      return { ok: true, message: `E-mail de teste enviado para ${recipients.join(', ')}!` };
    }
    return {
      ok: false,
      message: data?.log?.providerError || data?.error || 'Falha no envio via Resend.',
    };
  };

  const handleCreateAdminUser = async (email: string, password: string) => {
    const res = await adminFetch('/api/observatory/admin?action=create-admin', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await fetchAdminUsers();
      return { ok: true, message: `Usuário ${email} criado no Neon.` };
    }
    return { ok: false, error: data?.error || 'Falha ao criar usuário.' };
  };

  const handleResetAdminPassword = async (adminId: number, newPassword: string) => {
    const res = await adminFetch('/api/observatory/admin?action=reset-admin-password', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await fetchAdminUsers();
      return { ok: true, message: data?.message || 'Senha redefinida no Neon.' };
    }
    return { ok: false, error: data?.error || 'Falha ao redefinir senha.' };
  };

  const handleToggleAdminActive = async (adminId: number, isActive: boolean) => {
    const res = await adminFetch('/api/observatory/admin?action=toggle-admin', {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminId, isActive }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      await fetchAdminUsers();
      return { ok: true };
    }
    return { ok: false, error: data?.error || 'Falha ao atualizar status do usuário.' };
  };

  const tabs: Array<{ id: MonitoringTabId; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Visão Geral', icon: <LayoutDashboard size={15} /> },
    { id: 'health', label: 'Saúde & Bancos', icon: <Server size={15} /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 size={15} /> },
    { id: 'bugs', label: 'Bugs', icon: <Bug size={15} /> },
    { id: 'incidents', label: 'Incidentes & E-mails', icon: <AlertTriangle size={15} /> },
    { id: 'settings', label: 'Configurações', icon: <Settings size={15} /> },
  ];

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '2rem 1.5rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.25rem 0.7rem', borderRadius: '999px', backgroundColor: 'rgba(196, 169, 98, 0.16)', border: '1px solid rgba(196, 169, 98, 0.35)', color: '#C4A962', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
            <Activity size={13} /> Yesode Observatory · R$ 0,00/mês
          </div>
          <h1 style={{ margin: 0, fontSize: '1.85rem', fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.03em' }}>
            Central de Observabilidade do Ecossistema
          </h1>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem' }}>
          <button
            onClick={fetchOverview}
            disabled={isLoading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.9rem',
              borderRadius: '10px',
              border: '1px solid rgba(255,255,255,0.14)',
              backgroundColor: '#12141A',
              color: '#E5E7EB',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={14} /> Atualizar
          </button>
          <button
            onClick={handleRunManualCheck}
            disabled={isCheckingNow}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #C4A962 0%, #E0C277 100%)',
              color: '#0A0F1C',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: isCheckingNow ? 'not-allowed' : 'pointer',
            }}
          >
            <Activity size={14} /> {isCheckingNow ? 'Checando...' : 'Verificar Tudo Agora'}
          </button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.5rem', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '0.85rem' }}>
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 0.95rem',
                borderRadius: '10px',
                border: active ? '1px solid rgba(196, 169, 98, 0.45)' : '1px solid rgba(255,255,255,0.08)',
                backgroundColor: active ? 'rgba(196, 169, 98, 0.16)' : '#12141A',
                color: active ? '#C4A962' : '#9CA3AF',
                fontWeight: active ? 700 : 500,
                fontSize: '0.84rem',
                cursor: 'pointer',
              }}
            >
              {tab.icon} {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {isLoading && !overview ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#9CA3AF' }}>
          Carregando telemetria do Yesode Observatory...
        </div>
      ) : loadError ? (
        <div style={{ padding: '1.5rem', borderRadius: '14px', backgroundColor: 'rgba(248, 113, 113, 0.1)', border: '1px solid rgba(248, 113, 113, 0.3)', color: '#FCA5A5' }}>
          <strong>Erro ao conectar ao Observatory:</strong> {loadError}
          <div style={{ fontSize: '0.82rem', color: '#D1D5DB', marginTop: '0.4rem' }}>
            Certifique-se de configurar <code>DATABASE_URL</code> (ou <code>OBSERVATORY_DATABASE_URL</code>) no ambiente. As tabelas do Observatory são criadas automaticamente na primeira conexão.
          </div>
        </div>
      ) : overview ? (
        <>
          {activeTab === 'overview' && (
            <OverviewTab
              overview={overview}
              onAcknowledgeIncident={handleAcknowledgeIncident}
              onNavigateTab={(t) => setActiveTab(t)}
            />
          )}
          {activeTab === 'health' && (
            <ServicesHealthTab
              overview={overview}
              isCheckingNow={isCheckingNow}
              onRunManualCheck={handleRunManualCheck}
            />
          )}
          {activeTab === 'analytics' && (
            <AnalyticsTab
              analytics={analytics}
              periodDays={periodDays}
              selectedService={analyticsService}
              isLoading={isLoadingAnalytics}
              onChangePeriod={setPeriodDays}
              onChangeService={setAnalyticsService}
            />
          )}
          {activeTab === 'bugs' && (
            <BugsTab
              groups={errorGroups}
              selectedDetail={selectedDetail}
              filterService={bugService}
              filterStatus={bugStatus}
              filterSeverity={bugSeverity}
              onFilterChange={(patch) => {
                if (patch.service !== undefined) setBugService(patch.service);
                if (patch.status !== undefined) setBugStatus(patch.status);
                if (patch.severity !== undefined) setBugSeverity(patch.severity);
              }}
              onSelectGroup={handleSelectErrorGroup}
              onUpdateStatus={handleUpdateErrorStatus}
            />
          )}
          {activeTab === 'incidents' && (
            <IncidentsTab
              overview={overview}
              onAcknowledgeIncident={handleAcknowledgeIncident}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsTab
              settings={overview.settings}
              adminUsers={adminUsers}
              currentUserEmail={currentUser?.email || ''}
              onSaveSettings={handleSaveSettings}
              onSendTestEmail={handleSendTestEmail}
              onChangePassword={changePassword}
              onCreateAdminUser={handleCreateAdminUser}
              onResetAdminPassword={handleResetAdminPassword}
              onToggleAdminActive={handleToggleAdminActive}
            />
          )}
        </>
      ) : null}
    </div>
  );
};
