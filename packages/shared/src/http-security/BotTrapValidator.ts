import { BotDetectedError } from './SecurityErrors.ts';

export interface BotTrapPayload {
  honeypot?: string;
  submitTimeDeltaMs?: number;
}

export class BotTrapValidator {
  public static readonly MIN_FILL_TIME_MS = 1800; // Humans take at least 1.8s to fill name, email, and company

  public static validate(payload: BotTrapPayload): void {
    // 1. Honeypot check: hidden field filled by automated scrapers
    if (payload.honeypot && payload.honeypot.trim().length > 0) {
      throw new BotDetectedError('Bot signature match (honeypot trap triggered).');
    }

    // 2. Time-trap check: form submitted in sub-second time
    if (
      payload.submitTimeDeltaMs !== undefined &&
      payload.submitTimeDeltaMs < BotTrapValidator.MIN_FILL_TIME_MS
    ) {
      throw new BotDetectedError('Bot signature match (sub-second form fill).');
    }
  }
}
