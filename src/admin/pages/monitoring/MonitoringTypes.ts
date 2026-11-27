import type {
  AdminUserPublicSummary,
  AnalyticsSummaryResponse,
  ErrorGroupRecord,
  ErrorInvestigationStatus,
  ErrorOccurrenceRecord,
  ObservatoryOverviewPayload,
  ObservatorySettingsRecord,
  ServiceSlug,
} from '@modules/observatory/domain/entities/ObservatoryTypes';

export type MonitoringTabId =
  | 'overview'
  | 'health'
  | 'analytics'
  | 'bugs'
  | 'incidents'
  | 'settings';

export type {
  AdminUserPublicSummary,
  AnalyticsSummaryResponse,
  ErrorGroupRecord,
  ErrorInvestigationStatus,
  ErrorOccurrenceRecord,
  ObservatoryOverviewPayload,
  ObservatorySettingsRecord,
  ServiceSlug,
};

export const STATUS_COLORS: Record<string, { text: string; bg: string; border: string; label: string }> = {
  online: { text: '#34D399', bg: 'rgba(52, 211, 153, 0.12)', border: 'rgba(52, 211, 153, 0.35)', label: 'ONLINE' },
  operational: { text: '#34D399', bg: 'rgba(52, 211, 153, 0.12)', border: 'rgba(52, 211, 153, 0.35)', label: 'OPERACIONAL' },
  degraded: { text: '#FBBF24', bg: 'rgba(251, 191, 36, 0.12)', border: 'rgba(251, 191, 36, 0.35)', label: 'DEGRADADO' },
  offline: { text: '#F87171', bg: 'rgba(248, 113, 113, 0.14)', border: 'rgba(248, 113, 113, 0.4)', label: 'OFFLINE' },
  critical: { text: '#F87171', bg: 'rgba(248, 113, 113, 0.14)', border: 'rgba(248, 113, 113, 0.4)', label: 'CRÍTICO' },
  maintenance: { text: '#38BDF8', bg: 'rgba(56, 189, 248, 0.12)', border: 'rgba(56, 189, 248, 0.35)', label: 'MANUTENÇÃO' },
  unknown: { text: '#9CA3AF', bg: 'rgba(156, 163, 175, 0.12)', border: 'rgba(156, 163, 175, 0.3)', label: 'AGUARDANDO' },
  error: { text: '#F87171', bg: 'rgba(248, 113, 113, 0.12)', border: 'rgba(248, 113, 113, 0.35)', label: 'ERRO' },
  warning: { text: '#FBBF24', bg: 'rgba(251, 191, 36, 0.12)', border: 'rgba(251, 191, 36, 0.35)', label: 'AVISO' },
  info: { text: '#60A5FA', bg: 'rgba(96, 165, 250, 0.12)', border: 'rgba(96, 165, 250, 0.35)', label: 'INFO' },
};

export function formatDateTimeBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatDurationSeconds(sec: number | null): string {
  if (sec === null || sec === undefined) return 'Em aberto';
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ${sec % 60}s`;
  const hrs = Math.floor(min / 60);
  return `${hrs}h ${min % 60}m`;
}
