import type { PortalSqlRunner } from '../db/PortalDb.ts';

export interface PortalMeetingDto {
  id: number;
  projectId: number | null;
  title: string;
  startsAt: string;
  meetingLink: string | null;
  clientSummary: string;
}

export interface PortalReceivableDto {
  id: number;
  projectId: number | null;
  description: string;
  expectedAmount: string;
  receivedAmount: string;
  remainingAmount: string;
  currency: string;
  dueDate: string;
  status: string;
  invoiceRef: string | null;
  clientNotes: string;
}

function toCents(val: unknown): number {
  const num = Number.parseFloat(String(val || '0'));
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export class PortalExternalViewsRepository {
  constructor(private readonly sql: PortalSqlRunner) {}

  public async listClientMeetings(companyId: number): Promise<PortalMeetingDto[]> {
    const rows = await this.sql.query(
      `SELECT id, project_id, title, starts_at, meeting_link, client_summary
       FROM internal_os.meetings
       WHERE company_id = $1 AND is_client_visible = TRUE
       ORDER BY starts_at DESC, id DESC
       LIMIT 50`,
      [companyId]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      projectId: r.project_id != null ? Number(r.project_id) : null,
      title: String(r.title),
      startsAt: String(r.starts_at),
      meetingLink: r.meeting_link ? String(r.meeting_link) : null,
      clientSummary: String(r.client_summary || ''),
    }));
  }

  public async getClientFinanceSummary(companyId: number): Promise<{
    totals: {
      totalExpectedBrl: string;
      totalPaidBrl: string;
      totalOpenBrl: string;
    };
    items: PortalReceivableDto[];
  }> {
    // Strictly read-only, strictly scoped to company_id AND is_client_visible = TRUE.
    // Never exposes internal payables, margins, costs, or bank accounts.
    const rows = await this.sql.query(
      `SELECT id, project_id, description, expected_amount, received_amount,
              currency, due_date, status, invoice_ref, client_notes
       FROM internal_os.receivables
       WHERE company_id = $1
         AND is_client_visible = TRUE
         AND status != 'cancelled'
       ORDER BY due_date ASC, id DESC
       LIMIT 100`,
      [companyId]
    );

    let expectedCents = 0;
    let paidCents = 0;

    const items: PortalReceivableDto[] = rows.map((r) => {
      const exp = toCents(r.expected_amount);
      const rec = toCents(r.received_amount);
      const rem = Math.max(0, exp - rec);
      if (String(r.currency || 'BRL') === 'BRL') {
        expectedCents += exp;
        paidCents += rec;
      }
      return {
        id: Number(r.id),
        projectId: r.project_id != null ? Number(r.project_id) : null,
        description: String(r.description),
        expectedAmount: fromCents(exp),
        receivedAmount: fromCents(rec),
        remainingAmount: fromCents(rem),
        currency: String(r.currency || 'BRL'),
        dueDate: String(r.due_date).slice(0, 10),
        status: String(r.status),
        invoiceRef: r.invoice_ref ? String(r.invoice_ref) : null,
        clientNotes: String(r.client_notes || ''),
      };
    });

    return {
      totals: {
        totalExpectedBrl: fromCents(expectedCents),
        totalPaidBrl: fromCents(paidCents),
        totalOpenBrl: fromCents(Math.max(0, expectedCents - paidCents)),
      },
      items,
    };
  }
}
