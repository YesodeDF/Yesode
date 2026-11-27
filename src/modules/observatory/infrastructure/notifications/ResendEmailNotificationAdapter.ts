import { Resend } from 'resend';
import type {
  IAlertNotificationPort,
  SendAlertEmailInput,
  SendAlertEmailResult,
} from '../../domain/ports/IAlertNotificationPort.ts';

export class ResendEmailNotificationAdapter implements IAlertNotificationPort {
  private readonly apiKey: string;
  private readonly client: Resend | null;

  constructor(apiKey?: string) {
    this.apiKey = (apiKey || process.env.RESEND_API_KEY || '').trim();
    this.client = this.apiKey && this.apiKey !== 're_mock_key' ? new Resend(this.apiKey) : null;
  }

  public async sendEmail(input: SendAlertEmailInput): Promise<SendAlertEmailResult> {
    if (!this.client) {
      return {
        ok: false,
        providerMessageId: null,
        error: 'RESEND_API_KEY não configurada ou em modo mock.',
      };
    }

    try {
      const response = await this.client.emails.send({
        from: input.from,
        to: input.to,
        subject: input.subject,
        html: input.html,
      });

      if (response.error) {
        return {
          ok: false,
          providerMessageId: null,
          error: response.error.message || 'Erro retornado pela API do Resend.',
        };
      }

      return {
        ok: true,
        providerMessageId: response.data?.id || null,
        error: null,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        providerMessageId: null,
        error: err instanceof Error ? err.message : 'Exceção de rede ao chamar Resend.',
      };
    }
  }
}
