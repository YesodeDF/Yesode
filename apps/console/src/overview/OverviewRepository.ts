import type { InternalSqlRunner } from '../internal-os/InternalOsDb.ts';
import { FinanceRepository } from '../finance/FinanceRepository.ts';

export interface ExecutiveOverview {
  kpis: {
    openOpportunitiesCount: number;
    stalledOpportunitiesCount: number;
    openPipelineValueBrl: string;
    activeClientsCount: number;
    activeProjectsCount: number;
    atRiskProjectsCount: number;
    overdueTasksCount: number;
    overdueReceivablesCount: number;
    unreadNotificationsCount: number;
  };
  cashflow: {
    realizedInflow: string;
    realizedOutflow: string;
    netRealized: string;
    projectedReceivablesOpen: string;
    projectedPayablesOpen: string;
    overdueReceivablesAmount: string;
  };
  observatoryServices: Array<{
    slug: string;
    displayName: string;
    currentStatus: string;
    lastHttpLatencyMs: number | null;
  }>;
  notifications: Array<{
    id: number;
    kind: string;
    title: string;
    message: string;
    targetRoute: string | null;
    isRead: boolean;
    createdAt: string;
  }>;
}

export class OverviewRepository {
  private readonly sql: InternalSqlRunner;
  constructor(sql: InternalSqlRunner) {
    this.sql = sql;
  }

  public async getExecutiveOverview(): Promise<ExecutiveOverview> {
    const finance = new FinanceRepository(this.sql);
    const [oppRows, clientRows, projRows, taskRows, recRows, notifRows, obsRows, cashflow] =
      await Promise.all([
        this.sql.query(
          `SELECT COUNT(*) FILTER (WHERE stage_slug NOT IN ('won', 'lost'))::int AS open_count,
                  COUNT(*) FILTER (WHERE stage_slug NOT IN ('won', 'lost') AND (TRIM(next_action) = '' OR updated_at < NOW() - INTERVAL '7 days'))::int AS stalled_count,
                  COALESCE(SUM(estimated_value) FILTER (WHERE stage_slug NOT IN ('won', 'lost') AND currency = 'BRL'), 0.00) AS open_value
           FROM internal_os.opportunities`
        ),
        this.sql.query(
          `SELECT COUNT(*)::int AS total FROM internal_os.companies WHERE lifecycle_stage = 'client'`
        ),
        this.sql.query(
          `SELECT COUNT(*) FILTER (WHERE status IN ('planned', 'active', 'at_risk'))::int AS active_count,
                  COUNT(*) FILTER (WHERE status = 'at_risk')::int AS at_risk_count
           FROM internal_os.projects`
        ),
        this.sql.query(
          `SELECT COUNT(*) FILTER (WHERE due_date < CURRENT_DATE AND status NOT IN ('done', 'cancelled'))::int AS overdue_count
           FROM internal_os.tasks`
        ),
        this.sql.query(
          `SELECT COUNT(*) FILTER (WHERE due_date < CURRENT_DATE AND status NOT IN ('paid', 'cancelled'))::int AS overdue_count
           FROM internal_os.receivables`
        ),
        this.sql.query(
          `SELECT id, kind, title, message, target_route, is_read, created_at
           FROM internal_os.notifications
           ORDER BY is_read ASC, created_at DESC
           LIMIT 15`
        ),
        this.sql.query(
          `SELECT slug, display_name, current_status, last_http_latency_ms
           FROM public.observatory_services
           WHERE is_enabled = TRUE
           ORDER BY slug`
        ).catch(() => []),
        finance.getCashflowSummary('BRL'),
      ]);

    const unreadCount = notifRows.filter((n) => !n.is_read).length;

    return {
      kpis: {
        openOpportunitiesCount: Number(oppRows[0]?.open_count || 0),
        stalledOpportunitiesCount: Number(oppRows[0]?.stalled_count || 0),
        openPipelineValueBrl: Number(oppRows[0]?.open_value || 0).toFixed(2),
        activeClientsCount: Number(clientRows[0]?.total || 0),
        activeProjectsCount: Number(projRows[0]?.active_count || 0),
        atRiskProjectsCount: Number(projRows[0]?.at_risk_count || 0),
        overdueTasksCount: Number(taskRows[0]?.overdue_count || 0),
        overdueReceivablesCount: Number(recRows[0]?.overdue_count || 0),
        unreadNotificationsCount: unreadCount,
      },
      cashflow: {
        realizedInflow: cashflow.realizedInflow,
        realizedOutflow: cashflow.realizedOutflow,
        netRealized: cashflow.netRealized,
        projectedReceivablesOpen: cashflow.projectedReceivablesOpen,
        projectedPayablesOpen: cashflow.projectedPayablesOpen,
        overdueReceivablesAmount: cashflow.overdueReceivablesAmount,
      },
      observatoryServices: obsRows.map((s) => ({
        slug: String(s.slug),
        displayName: String(s.display_name),
        currentStatus: String(s.current_status),
        lastHttpLatencyMs: s.last_http_latency_ms != null ? Number(s.last_http_latency_ms) : null,
      })),
      notifications: notifRows.map((n) => ({
        id: Number(n.id),
        kind: String(n.kind),
        title: String(n.title),
        message: String(n.message),
        targetRoute: n.target_route ? String(n.target_route) : null,
        isRead: Boolean(n.is_read),
        createdAt: new Date(String(n.created_at)).toISOString(),
      })),
    };
  }

  public async markNotificationRead(id: number): Promise<void> {
    await this.sql.query(`UPDATE internal_os.notifications SET is_read = TRUE WHERE id = $1`, [id]);
  }
}
