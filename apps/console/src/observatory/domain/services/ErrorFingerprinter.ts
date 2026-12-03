import crypto from 'crypto';
import type { OriginChannel, ServiceSlug, Severity } from '../entities/ObservatoryTypes.ts';
import { PrivacySanitizer } from './PrivacySanitizer.ts';

export interface SeverityClassificationInput {
  serviceSlug: ServiceSlug;
  originChannel: OriginChannel;
  requestedSeverity?: Severity;
  errorName: string;
  message: string;
  diagnosticCode?: string;
  existingOccurrencesCount?: number;
}

export class ErrorFingerprinter {
  public static normalizeMessageForFingerprint(message: string): string {
    const sanitized = PrivacySanitizer.sanitizeDiagnosticText(message, 400);
    return sanitized
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<UUID>')
      .replace(/\b0x[0-9a-f]+\b/gi, '<HEX>')
      .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?/g, '<TIMESTAMP>')
      .replace(/https?:\/\/[^\s]+/gi, '<URL>')
      .replace(/\b\d+\b/g, '<N>')
      .replace(/\s+/g, ' ')
      .trim();
  }

  public static computeFingerprint(params: {
    serviceSlug: ServiceSlug;
    originChannel: OriginChannel;
    errorName: string;
    normalizedMessage: string;
    primaryRoute: string | null;
  }): string {
    const canonical = [
      params.serviceSlug,
      params.originChannel,
      params.errorName.trim().slice(0, 80),
      params.normalizedMessage.slice(0, 240),
      (params.primaryRoute || '/').slice(0, 120),
    ].join('|');

    return crypto.createHash('sha256').update(canonical).digest('hex');
  }

  /**
   * Enforces contextual severity rules so expected user actions (like denying camera
   * permission in Wedding Photos) never pollute critical error queues or trigger emails.
   */
  public static classifySeverity(input: SeverityClassificationInput): Severity {
    const combined = `${input.errorName} ${input.message} ${input.diagnosticCode || ''}`.toLowerCase();

    // Wedding & browser camera/storage domain rules
    if (
      combined.includes('notallowederror') ||
      combined.includes('permission denied') ||
      combined.includes('camera_permission_denied') ||
      combined.includes('notreadableerror') && combined.includes('aborted')
    ) {
      return 'info';
    }

    if (
      combined.includes('notfounderror') ||
      combined.includes('requested device not found') ||
      combined.includes('camera_not_found')
    ) {
      return 'info';
    }

    if (
      combined.includes('quotaexceedederror') ||
      combined.includes('idb_quota_exceeded')
    ) {
      // Isolated storage quota hit on a guest phone is a warning; repeated failures escalate to error (never critical email)
      return (input.existingOccurrencesCount ?? 0) >= 5 ? 'error' : 'warning';
    }

    if (
      combined.includes('idb_persistent_failure') ||
      combined.includes('indexeddb') ||
      combined.includes('idbdatabase')
    ) {
      return 'error';
    }

    // Security boundary: untrusted browser channel can never self-promote to 'critical'
    if (input.originChannel === 'browser') {
      if (input.requestedSeverity === 'info' || input.requestedSeverity === 'warning') {
        return input.requestedSeverity;
      }
      return 'error';
    }

    // Trusted server-to-server channel
    if (input.requestedSeverity === 'critical' || input.requestedSeverity === 'error' || input.requestedSeverity === 'warning' || input.requestedSeverity === 'info') {
      return input.requestedSeverity;
    }

    return 'error';
  }
}
