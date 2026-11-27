export interface SendAlertEmailInput {
  from: string;
  to: string[];
  subject: string;
  html: string;
}

export interface SendAlertEmailResult {
  ok: boolean;
  providerMessageId: string | null;
  error: string | null;
}

export interface IAlertNotificationPort {
  sendEmail(input: SendAlertEmailInput): Promise<SendAlertEmailResult>;
}
