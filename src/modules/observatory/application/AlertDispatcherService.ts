import type {
  IncidentRecord,
  NotificationLogRecord,
} from '../domain/entities/ObservatoryTypes.ts';
import type { IAlertNotificationPort } from '../domain/ports/IAlertNotificationPort.ts';
import type { IObservatoryStoragePort } from '../domain/ports/IObservatoryStoragePort.ts';
import { IncidentPolicy } from '../domain/services/IncidentPolicy.ts';

export class AlertDispatcherService {
  private readonly storage: IObservatoryStoragePort;
  private readonly notifier: IAlertNotificationPort;

  constructor(storage: IObservatoryStoragePort, notifier: IAlertNotificationPort) {
    this.storage = storage;
    this.notifier = notifier;
  }

  private getSenderAddress(): string {
    return (
      process.env.OBSERVATORY_ALERT_FROM?.trim() ||
      'Yesode Monitor <alerts@yesode.com>'
    );
  }

  private getDashboardUrl(): string {
    const base = (process.env.YESODE_BASE_URL || 'https://yesode.com')
      .trim()
      .replace(/\/+$/, '');
    return `${base}/admin/monitoring`;
  }

  public async notifyIncidentOpenedOrConfirmed(params: {
    incident: IncidentRecord;
    isNewlyOpened: boolean;
    reason: string;
    extraDetails?: string;
  }): Promise<NotificationLogRecord | null> {
    const settings = await this.storage.getSettings();
    const sender = this.getSenderAddress();
    const recipients = settings.alertRecipients.length > 0
      ? settings.alertRecipients
      : [process.env.OBSERVATORY_ALERT_TO?.trim() || 'filipe.nogueira@yesode.com'];

    const emailContent = IncidentPolicy.buildIncidentEmailHtml({
      mode: params.incident.incidentKind === 'scheduler_inactive' ? 'scheduler_alert' : 'opened',
      incident: params.incident,
      dashboardUrl: this.getDashboardUrl(),
      extraDetails: params.extraDetails,
    });

    if (!params.isNewlyOpened && IncidentPolicy.isWithinCooldown(params.incident.cooldownUntil)) {
      return this.storage.logNotification({
        incidentId: params.incident.id,
        notificationType:
          params.incident.incidentKind === 'scheduler_inactive' ? 'scheduler_alert' : 'incident_alert',
        senderEmail: sender,
        recipientEmail: recipients.join(', '),
        subject: emailContent.subject,
        reason: params.reason,
        deliveryStatus: 'suppressed_cooldown',
        providerMessageId: null,
        providerError: null,
      });
    }

    const sentToday = await this.storage.countSentNotificationsTodayUtc();
    if (!IncidentPolicy.canSendEmailUnderBudget(sentToday, settings)) {
      return this.storage.logNotification({
        incidentId: params.incident.id,
        notificationType:
          params.incident.incidentKind === 'scheduler_inactive' ? 'scheduler_alert' : 'incident_alert',
        senderEmail: sender,
        recipientEmail: recipients.join(', '),
        subject: emailContent.subject,
        reason: params.reason,
        deliveryStatus: 'suppressed_daily_budget',
        providerMessageId: null,
        providerError: `Orçamento diário (${settings.dailyEmailBudget} e-mails/dia) atingido para proteger leads comerciais.`,
      });
    }

    const sendResult = await this.notifier.sendEmail({
      from: sender,
      to: recipients,
      subject: emailContent.subject,
      html: emailContent.html,
    });

    if (sendResult.ok) {
      await this.storage.updateIncidentNotificationMeta(
        params.incident.id,
        IncidentPolicy.computeNextCooldown(settings.cooldownMinutes)
      );
    }

    return this.storage.logNotification({
      incidentId: params.incident.id,
      notificationType:
        params.incident.incidentKind === 'scheduler_inactive' ? 'scheduler_alert' : 'incident_alert',
      senderEmail: sender,
      recipientEmail: recipients.join(', '),
      subject: emailContent.subject,
      reason: params.reason,
      deliveryStatus: sendResult.ok ? 'sent' : 'failed_provider',
      providerMessageId: sendResult.providerMessageId,
      providerError: sendResult.error,
    });
  }

  public async notifyIncidentRecovered(incident: IncidentRecord): Promise<NotificationLogRecord | null> {
    if (incident.notificationsCount === 0) {
      return null;
    }

    const settings = await this.storage.getSettings();
    const sender = this.getSenderAddress();
    const recipients = settings.alertRecipients.length > 0
      ? settings.alertRecipients
      : [process.env.OBSERVATORY_ALERT_TO?.trim() || 'filipe.nogueira@yesode.com'];

    const emailContent = IncidentPolicy.buildIncidentEmailHtml({
      mode: 'recovered',
      incident,
      dashboardUrl: this.getDashboardUrl(),
    });

    const sentToday = await this.storage.countSentNotificationsTodayUtc();
    if (!IncidentPolicy.canSendEmailUnderBudget(sentToday, settings)) {
      return this.storage.logNotification({
        incidentId: incident.id,
        notificationType: 'incident_recovered',
        senderEmail: sender,
        recipientEmail: recipients.join(', '),
        subject: emailContent.subject,
        reason: 'Recuperação detectada, porém cota diária do Observatory atingida.',
        deliveryStatus: 'suppressed_daily_budget',
        providerMessageId: null,
        providerError: null,
      });
    }

    const sendResult = await this.notifier.sendEmail({
      from: sender,
      to: recipients,
      subject: emailContent.subject,
      html: emailContent.html,
    });

    return this.storage.logNotification({
      incidentId: incident.id,
      notificationType: 'incident_recovered',
      senderEmail: sender,
      recipientEmail: recipients.join(', '),
      subject: emailContent.subject,
      reason: `Normalização confirmada após ${incident.durationSeconds ?? 0}s.`,
      deliveryStatus: sendResult.ok ? 'sent' : 'failed_provider',
      providerMessageId: sendResult.providerMessageId,
      providerError: sendResult.error,
    });
  }

  public async sendManualTestEmail(overrideRecipients?: string[]): Promise<NotificationLogRecord> {
    const settings = await this.storage.getSettings();
    const sender = this.getSenderAddress();
    const recipients =
      overrideRecipients && overrideRecipients.length > 0
        ? overrideRecipients
        : settings.alertRecipients;

    const emailContent = IncidentPolicy.buildIncidentEmailHtml({
      mode: 'manual_test',
      dashboardUrl: this.getDashboardUrl(),
    });

    const sendResult = await this.notifier.sendEmail({
      from: sender,
      to: recipients,
      subject: emailContent.subject,
      html: emailContent.html,
    });

    return this.storage.logNotification({
      incidentId: null,
      notificationType: 'manual_test',
      senderEmail: sender,
      recipientEmail: recipients.join(', '),
      subject: emailContent.subject,
      reason: 'Disparo manual de teste pelo painel administrativo',
      deliveryStatus: sendResult.ok ? 'sent' : 'failed_provider',
      providerMessageId: sendResult.providerMessageId,
      providerError: sendResult.error,
    });
  }
}
