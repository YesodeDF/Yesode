import type {
  EnvironmentName,
  ServiceSlug,
  Severity,
} from '../domain/entities/ObservatoryTypes.ts';
import type { IObservatoryStoragePort } from '../domain/ports/IObservatoryStoragePort.ts';
import { ErrorFingerprinter } from '../domain/services/ErrorFingerprinter.ts';
import { PrivacySanitizer } from '../domain/services/PrivacySanitizer.ts';
import type { AlertDispatcherService } from './AlertDispatcherService.ts';

export interface ServerEventInput {
  service: ServiceSlug;
  environment?: EnvironmentName;
  errorName: string;
  message: string;
  stack?: string | null;
  route?: string | null;
  severity?: Severity;
  release?: string | null;
  diagnosticCode?: string;
  meta?: Record<string, string | number | boolean | null>;
}

export class IngestServerEventUseCase {
  private readonly storage: IObservatoryStoragePort;
  private readonly alerts: AlertDispatcherService;

  constructor(storage: IObservatoryStoragePort, alerts: AlertDispatcherService) {
    this.storage = storage;
    this.alerts = alerts;
  }

  public async execute(input: ServerEventInput): Promise<{
    groupId: number;
    severity: Severity;
    incidentOpened: boolean;
  }> {
    const cleanRoute = input.route
      ? PrivacySanitizer.sanitizeRouteAndCampaign(input.route).routePath
      : null;
    const errorName = PrivacySanitizer.cleanToken(input.errorName) || 'ServerError';
    const sanitizedMessage = PrivacySanitizer.sanitizeDiagnosticText(input.message, 1200);
    const normalizedMessage = ErrorFingerprinter.normalizeMessageForFingerprint(input.message);

    const fingerprint = ErrorFingerprinter.computeFingerprint({
      serviceSlug: input.service,
      originChannel: 'server',
      errorName,
      normalizedMessage,
      primaryRoute: cleanRoute,
    });

    const severity = ErrorFingerprinter.classifySeverity({
      serviceSlug: input.service,
      originChannel: 'server',
      requestedSeverity: input.severity || 'error',
      errorName,
      message: input.message,
      diagnosticCode: input.diagnosticCode,
    });

    const { group } = await this.storage.recordErrorEvent({
      serviceSlug: input.service,
      environment: input.environment || 'production',
      originChannel: 'server',
      severity,
      errorName,
      normalizedMessage,
      sanitizedMessage,
      sanitizedStack: input.stack
        ? PrivacySanitizer.sanitizeDiagnosticText(input.stack, 3500)
        : null,
      routePath: cleanRoute,
      browserAgentSummary: 'Node.js Serverless',
      releaseVersion: PrivacySanitizer.cleanToken(input.release),
      fingerprint,
      diagnosticMeta: input.meta || {},
    });

    let incidentOpened = false;
    if (severity === 'critical') {
      const { incident, isNewlyOpened } = await this.storage.openOrConfirmIncident({
        dedupKey: `${input.service}:critical_server_error:${fingerprint.slice(0, 16)}`,
        serviceSlug: input.service,
        incidentKind: 'critical_server_error',
        severity: 'critical',
        title: `[ERRO CRÍTICO] ${errorName} em ${input.service}`,
        identifiedCause: `${sanitizedMessage} (Rota: ${cleanRoute || 'N/A'})`,
        relatedErrorGroupId: group.id,
      });

      incidentOpened = isNewlyOpened;
      await this.alerts.notifyIncidentOpenedOrConfirmed({
        incident,
        isNewlyOpened,
        reason: `Exceção crítica reportada via canal HMAC: ${sanitizedMessage}`,
        extraDetails: `Ocorrências acumuladas: ${group.occurrencesCount}`,
      });
    }

    return {
      groupId: group.id,
      severity,
      incidentOpened,
    };
  }
}
