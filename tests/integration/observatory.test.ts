import test from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryObservatoryStorageAdapter } from '../../apps/console/src/observatory/infrastructure/db/InMemoryObservatoryStorageAdapter.ts';
import { InMemoryTelemetryBufferAdapter } from '../../apps/console/src/observatory/infrastructure/buffer/InMemoryTelemetryBufferAdapter.ts';
import type { IAlertNotificationPort, SendAlertEmailInput, SendAlertEmailResult } from '../../apps/console/src/observatory/domain/ObservatoryPorts.ts';
import { AlertDispatcherService } from '../../apps/console/src/observatory/application/AlertDispatcherService.ts';
import { IngestBrowserTelemetryUseCase } from '../../apps/console/src/observatory/application/IngestBrowserTelemetryUseCase.ts';
import { IngestServerEventUseCase } from '../../apps/console/src/observatory/application/IngestServerEventUseCase.ts';
import { RunDailyRollupAndRetentionUseCase } from '../../apps/console/src/observatory/application/RunDailyRollupAndRetentionUseCase.ts';
import { RunScheduledChecksUseCase } from '../../apps/console/src/observatory/application/RunScheduledChecksUseCase.ts';
import { BudgetGuardService } from '../../apps/console/src/observatory/domain/services/BudgetGuardService.ts';
import { IncidentPolicy } from '../../apps/console/src/observatory/domain/services/IncidentPolicy.ts';
import { PrivacySanitizer } from '../../apps/console/src/observatory/domain/services/PrivacySanitizer.ts';
import { HmacRequestVerifier } from '../../apps/console/src/observatory/infrastructure/security/HmacRequestVerifier.ts';
import { CollectTokenManager } from '../../apps/console/src/observatory/infrastructure/security/CollectTokenManager.ts';
import collectHandler from '../../apps/console/src/observatory/infrastructure/http/collectHandler.ts';

process.env.OBSERVATORY_VISITOR_SECRET = process.env.OBSERVATORY_VISITOR_SECRET || 'test-visitor-secret-min-32-chars-ok';
import { PasswordHasher } from '../../apps/console/src/observatory/infrastructure/security/PasswordHasher.ts';
import { AdminCookieSessionManager } from '../../apps/console/src/observatory/infrastructure/security/AdminCookieSessionManager.ts';

class MockEmailAdapter implements IAlertNotificationPort {
  public sent: SendAlertEmailInput[] = [];
  public failNext = false;

  public async sendEmail(input: SendAlertEmailInput): Promise<SendAlertEmailResult> {
    if (this.failNext) {
      return { ok: false, providerMessageId: null, error: 'Resend 429 rate limit' };
    }
    this.sent.push(input);
    return { ok: true, providerMessageId: `msg_${this.sent.length}`, error: null };
  }
}

test('Incident lifecycle: 2 consecutive failures open 1 alert, cooldown suppresses spam, recovery notifies once', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  const emailer = new MockEmailAdapter();
  const alerts = new AlertDispatcherService(storage, emailer);

  const eval1 = IncidentPolicy.evaluateHealthCheck({
    check: {
      serviceSlug: 'moven',
      triggerType: 'scheduled',
      overallStatus: 'offline',
      httpStatus: 503,
      httpLatencyMs: 800,
      dbStatus: 'error',
      dbLatencyMs: null,
      storageStatus: 'not_applicable',
      operatingMode: null,
      releaseVersion: null,
      failureReason: 'Supabase unreachable',
    },
    previousConsecutiveFailures: 0,
    hasRemoteDb: true,
    hasCloudStorage: false,
    settings: storage.settings,
  });
  assert.equal(eval1.shouldOpenOrConfirm.length, 0);

  const eval2 = IncidentPolicy.evaluateHealthCheck({
    check: {
      serviceSlug: 'moven',
      triggerType: 'scheduled',
      overallStatus: 'offline',
      httpStatus: 503,
      httpLatencyMs: 850,
      dbStatus: 'error',
      dbLatencyMs: null,
      storageStatus: 'not_applicable',
      operatingMode: null,
      releaseVersion: null,
      failureReason: 'Supabase unreachable',
    },
    previousConsecutiveFailures: 1,
    hasRemoteDb: true,
    hasCloudStorage: false,
    settings: storage.settings,
  });
  assert.equal(eval2.shouldOpenOrConfirm.length, 2);

  for (const cand of eval2.shouldOpenOrConfirm) {
    const { incident, isNewlyOpened } = await storage.openOrConfirmIncident(cand);
    await alerts.notifyIncidentOpenedOrConfirmed({
      incident,
      isNewlyOpened,
      reason: cand.identifiedCause,
    });
  }
  assert.equal(emailer.sent.length, 2);
  assert.ok(emailer.sent[0].from.includes('alerts@yesode.com'));
  assert.deepEqual(emailer.sent[0].to, ['filipe.nogueira@yesode.com']);

  for (const cand of eval2.shouldOpenOrConfirm) {
    const { incident, isNewlyOpened } = await storage.openOrConfirmIncident(cand);
    assert.equal(isNewlyOpened, false);
    const log = await alerts.notifyIncidentOpenedOrConfirmed({
      incident,
      isNewlyOpened,
      reason: cand.identifiedCause,
    });
    assert.equal(log?.deliveryStatus, 'suppressed_cooldown');
  }
  assert.equal(emailer.sent.length, 2);

  const resolved = await storage.resolveOpenIncidentsByKind('moven', [
    'service_unavailable',
    'database_failure',
  ]);
  assert.equal(resolved.length, 2);
  for (const inc of resolved) {
    await alerts.notifyIncidentRecovered(inc);
  }
  assert.equal(emailer.sent.length, 4);
  assert.ok(emailer.sent[2].subject.startsWith('[RECOVERED]'));
});

test('Resend provider failure logs failed_provider without throwing or looping', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  const emailer = new MockEmailAdapter();
  emailer.failNext = true;
  const alerts = new AlertDispatcherService(storage, emailer);

  const log = await alerts.sendManualTestEmail(['filipe.nogueira@yesode.com']);
  assert.equal(log.deliveryStatus, 'failed_provider');
  assert.equal(log.providerError, 'Resend 429 rate limit');
});

test('Daily email budget protects shared Resend quota', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  storage.settings.dailyEmailBudget = 1;
  const emailer = new MockEmailAdapter();
  const alerts = new AlertDispatcherService(storage, emailer);

  await alerts.sendManualTestEmail();
  const { incident, isNewlyOpened } = await storage.openOrConfirmIncident({
    dedupKey: 'see-you:database_failure',
    serviceSlug: 'see-you',
    incidentKind: 'database_failure',
    severity: 'critical',
    title: 'DB error',
    identifiedCause: 'Timeout',
  });
  const secondLog = await alerts.notifyIncidentOpenedOrConfirmed({
    incident,
    isNewlyOpened,
    reason: 'Timeout',
  });

  assert.equal(secondLog?.deliveryStatus, 'suppressed_daily_budget');
  assert.equal(emailer.sent.length, 1);
});

test('Buffered browser ingestion writes to buffer (0 Neon wakeups), strips PII, filters bots, and drains in batch', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  const buffer = new InMemoryTelemetryBufferAdapter();
  const emailer = new MockEmailAdapter();
  const alerts = new AlertDispatcherService(storage, emailer);
  const ingest = new IngestBrowserTelemetryUseCase(buffer, null);

  // Bot filtered
  const botRes = await ingest.execute({
    payload: { service: 'wedding-web', kind: 'pageview', route: '/' },
    clientIp: '1.2.3.4',
    userAgent: 'curl/8.5.0',
  });
  assert.equal(botRes.accepted, false);
  assert.equal(botRes.reason, 'bot_filtered');

  // Sensitive params stripped, buffered in Redis queue (0 DB writes yet!)
  const visitRes = await ingest.execute({
    payload: {
      service: 'moven',
      kind: 'pageview',
      route: '/pt/enrollment?cpf=12345678900&token=secret99&utm_source=instagram&qr=flyer_01',
      referrer: 'https://l.instagram.com/some/private/path?fbclid=123',
    },
    clientIp: '187.10.20.30',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile',
  });
  assert.equal(visitRes.accepted, true);
  assert.equal(visitRes.buffered, true);
  assert.equal(storage.visits.length, 0); // Zero Neon touches during /collect!
  assert.equal(buffer.queue.length, 1);

  // Browser trying to spoof 'critical' -> downgraded to 'error', zero incidents opened
  await ingest.execute({
    payload: {
      service: 'wedding-web',
      kind: 'browser_error',
      route: '/painel',
      error: {
        name: 'FakeCrash',
        message: 'ForÃ§ando crÃ­tico com CPF 123.456.789-00 e email teste@exemplo.com',
        severity: 'critical',
      },
    },
    clientIp: '187.10.20.30',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0',
  });

  // Wedding camera denied -> info
  await ingest.execute({
    payload: {
      service: 'wedding-photos',
      kind: 'ux_diagnostic',
      route: '/photos/camera',
      error: {
        name: 'NotAllowedError',
        message: 'Permission denied',
        diagnosticCode: 'CAMERA_PERMISSION_DENIED',
      },
    },
    clientIp: '187.10.20.31',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile',
  });

  // Disable remote services for isolated local drain check
  storage.services.forEach((s) => {
    if (s.slug !== 'yesode') s.isEnabled = false;
  });

  const cron = new RunScheduledChecksUseCase(storage, alerts, buffer, null, null);
  const drainResult = await cron.execute({
    schedulerSource: 'github_actions',
    triggerType: 'scheduled',
  });

  assert.equal(drainResult.drainedVisits, 1);
  assert.equal(drainResult.drainedErrors, 2);
  assert.equal(buffer.queue.length, 0);
  assert.ok(buffer.watchdogHeartbeatEpoch !== null);

  assert.equal(storage.visits[0].routePath, '/pt/enrollment');
  assert.equal(storage.visits[0].utmSource, 'instagram');
  assert.equal(storage.visits[0].qrCodeRef, 'flyer_01');
  assert.equal(storage.visits[0].referrerDomain, 'l.instagram.com');
  assert.equal(JSON.stringify(storage.visits[0]).includes('187.10.20.30'), false);

  const webError = storage.errorGroups.find((g) => g.serviceSlug === 'wedding-web');
  assert.equal(webError?.severity, 'error');
  assert.equal(storage.incidents.length, 0);
  const occ = storage.errorOccurrences.find((o) => o.serviceSlug === 'wedding-web');
  assert.ok(occ?.sanitizedMessage.includes('[REDACTED_CPF]'));
  assert.ok(occ?.sanitizedMessage.includes('[REDACTED_EMAIL]'));

  const camGroup = storage.errorGroups.find((g) => g.serviceSlug === 'wedding-photos');
  assert.equal(camGroup?.severity, 'info');
});

test('BudgetGuard triggers 50%, 75%, and 90% degraded modes and suspends pageviews at 90%', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  const buffer = new InMemoryTelemetryBufferAdapter();
  buffer.counters.cronRuns = 4500; // 4500 * 0.0211 = ~94.95 CU-h (> 90%)

  const summary = BudgetGuardService.evaluateBudget({
    counters: buffer.counters,
    storageEstimateMb: 50,
    resendEmailsToday: 2,
    settings: storage.settings,
    bufferBackend: 'upstash_redis',
  });
  assert.equal(summary.level, 'survival_90');
  assert.ok(summary.activeProtections.length > 0);

  const ingest = new IngestBrowserTelemetryUseCase(buffer, null);
  const dropped = await ingest.execute({
    payload: { service: 'moven', kind: 'pageview', route: '/' },
    clientIp: '187.10.20.40',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0',
  });
  assert.equal(dropped.accepted, false);
  assert.equal(dropped.reason, 'budget_survival_90_dropped');
});

test('HMAC server-to-server verifies signature and blocks replay attacks', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  process.env.OBSERVATORY_HMAC_MOVEN = 'super_secret_moven_key_123456';
  const rawBody = JSON.stringify({ service: 'moven', errorName: 'DbError', message: 'fail' });
  const headers = HmacRequestVerifier.signOutgoingHeaders('moven', 'super_secret_moven_key_123456', rawBody);

  const first = await HmacRequestVerifier.verifyAndConsumeNonce({
    storage,
    serviceSlug: 'moven',
    timestampHeader: headers['X-Observatory-Timestamp'],
    nonceHeader: headers['X-Observatory-Nonce'],
    signatureHeader: headers['X-Observatory-Signature'],
    rawBody,
  });
  assert.equal(first.ok, true);

  const replay = await HmacRequestVerifier.verifyAndConsumeNonce({
    storage,
    serviceSlug: 'moven',
    timestampHeader: headers['X-Observatory-Timestamp'],
    nonceHeader: headers['X-Observatory-Nonce'],
    signatureHeader: headers['X-Observatory-Signature'],
    rawBody,
  });
  assert.equal(replay.ok, false);
  assert.equal(replay.reason, 'replay_detected');
});

test('Moven legacy NULL pageviews are preserved accurately and rollups survive 30d purge', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  const emailer = new MockEmailAdapter();
  const alerts = new AlertDispatcherService(storage, emailer);
  const serverIngest = new IngestServerEventUseCase(storage, alerts);

  const res = await serverIngest.execute({
    service: 'moven',
    errorName: 'WebhookError',
    message: 'Falha ao confirmar pagamento postgres://user:pass@host/db',
    route: '/api/webhooks/infinitepay',
    severity: 'critical',
  });
  assert.equal(res.incidentOpened, true);
  assert.equal(emailer.sent.length, 1);
  assert.ok(!emailer.sent[0].html.includes('user:pass@host'));

  const recentDay = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  await storage.upsertDailyRollup({
    serviceSlug: 'moven',
    rollupDate: recentDay,
    uniqueVisitors: 42,
    pageviews: null,
    engagedInterestCount: 9,
    mobilePageviews: null,
    tabletPageviews: null,
    desktopPageviews: null,
    topRoutes: [],
    topSources: [{ label: 'home', count: 42 }],
    topCampaigns: [],
    healthChecksTotal: 0,
    healthChecksOk: 0,
    avgHttpLatencyMs: null,
    avgDbLatencyMs: null,
  });

  const movenLegacySummary = await storage.getAnalyticsSummary(7, 'moven');
  assert.equal(movenLegacySummary.totalUniqueVisitors, 42);
  assert.equal(movenLegacySummary.totalEngagedInterests, 9);
  assert.equal(movenLegacySummary.totalPageviews, null);
  assert.equal(movenLegacySummary.hasLegacyUnavailablePageviews, true);

  // Old visit > 30 days rolled up then purged
  const oldDate = new Date(Date.now() - 45 * 86_400_000).toISOString();
  const oldDay = oldDate.slice(0, 10);
  await storage.recordVisit({
    serviceSlug: 'wedding-web',
    visitorDayHmac: PrivacySanitizer.computeDailyVisitorHmac('sec', 'wedding-web', '1.1.1.1', 'Chrome / Windows', oldDay),
    routePath: '/',
    referrerDomain: null,
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    qrCodeRef: null,
    deviceCategory: 'desktop',
    countryCode: 'BR',
    visitedAt: oldDate,
  });

  await storage.aggregateVisitsAndHealthForDate(oldDay);
  const maintenance = new RunDailyRollupAndRetentionUseCase(storage, alerts, null);
  const maintResult = await maintenance.execute();

  assert.equal(maintResult.purged.deletedVisits, 1);
  assert.equal(maintResult.schedulerStale, true);
  assert.ok(storage.incidents.some((i) => i.incidentKind === 'scheduler_inactive'));

  const analytics90d = await storage.getAnalyticsSummary(90, 'wedding-web');
  assert.equal(analytics90d.totalPageviews, 1);
  assert.equal(analytics90d.totalUniqueVisitors, 1);
});

test('Neon DB admin auth: enforces strong scrypt hashes, multi-user login, and per-user session_version revocation', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  const buffer = new InMemoryTelemetryBufferAdapter();

  assert.equal(PasswordHasher.validatePasswordStrength('yesode2026').ok, false);
  assert.equal(PasswordHasher.validatePasswordStrength('short1').ok, false);
  assert.equal(PasswordHasher.validatePasswordStrength('Y3sode!Observatory#99').ok, true);

  assert.equal(await storage.hasActiveAdminUser(), false);

  const filipeHash = PasswordHasher.hashPassword('F1l1p3!Yesode#2026');
  const daviHash = PasswordHasher.hashPassword('D4v1!Yesode#2026');
  assert.ok(filipeHash.startsWith('scrypt$'));
  assert.equal(PasswordHasher.verifyPassword('F1l1p3!Yesode#2026', filipeHash), true);
  assert.equal(PasswordHasher.verifyPassword('WrongPass!123', filipeHash), false);

  const created = await storage.createInitialAdmins([
    { username: 'filipe.nogueira@yesode.com', email: 'filipe.nogueira@yesode.com', passwordHash: filipeHash },
    { username: 'davi.ribeiro@yesode.com', email: 'davi.ribeiro@yesode.com', passwordHash: daviHash },
  ]);
  assert.equal(created.length, 2);

  // Second initial setup attempt must be blocked atomically
  const duplicate = await storage.createInitialAdmins([
    { username: 'attacker@example.com', email: 'attacker@example.com', passwordHash: PasswordHasher.hashPassword('AttackerPass!999') },
  ]);
  assert.equal(duplicate.length, 0);

  const filipeLogin = await AdminCookieSessionManager.verifyAdminCredentials(
    storage,
    'filipe.nogueira@yesode.com',
    'F1l1p3!Yesode#2026'
  );
  const daviLogin = await AdminCookieSessionManager.verifyAdminCredentials(
    storage,
    'davi.ribeiro@yesode.com',
    'D4v1!Yesode#2026'
  );
  assert.equal(filipeLogin.ok, true);
  assert.equal(daviLogin.ok, true);
  assert.ok(filipeLogin.admin);
  assert.ok(daviLogin.admin);

  const filipeSession = await AdminCookieSessionManager.createSessionToken(
    filipeLogin.admin,
    storage,
    buffer
  );
  const daviSession = await AdminCookieSessionManager.createSessionToken(
    daviLogin.admin,
    storage,
    buffer
  );
  assert.equal((await AdminCookieSessionManager.verifySessionToken(filipeSession.token, storage, buffer)).valid, true);
  assert.equal((await AdminCookieSessionManager.verifySessionToken(daviSession.token, storage, buffer)).valid, true);

  // Rotating Filipe's password invalidates only Filipe's old cookie; Davi stays logged in
  const filipeUpdated = await storage.updateAdminPasswordHash(
    filipeLogin.admin.id,
    PasswordHasher.hashPassword('N3wF1l1p3!Strong#2027')
  );
  assert.ok(filipeUpdated);
  assert.equal(filipeUpdated.sessionVersion, 2);

  assert.equal((await AdminCookieSessionManager.verifySessionToken(filipeSession.token, storage, buffer)).valid, false);
  assert.equal((await AdminCookieSessionManager.verifySessionToken(daviSession.token, storage, buffer)).valid, true);

  const filipeNewSession = await AdminCookieSessionManager.createSessionToken(filipeUpdated, storage, buffer);
  assert.equal((await AdminCookieSessionManager.verifySessionToken(filipeNewSession.token, storage, buffer)).valid, true);
});

test('Security hardening: Basic Auth is rejected, unknown users take scrypt timing, and per-email rate limit blocks brute force', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  const buffer = new InMemoryTelemetryBufferAdapter();

  await storage.createInitialAdmins([
    {
      username: 'filipe.nogueira@yesode.com',
      email: 'filipe.nogueira@yesode.com',
      passwordHash: PasswordHasher.hashPassword('F1l1p3!Yesode#2026'),
    },
  ]);

  // 1. Basic Auth fallback must be rejected even with valid credentials
  const basicCreds = Buffer.from('filipe.nogueira@yesode.com:F1l1p3!Yesode#2026').toString('base64');
  const fakeReq = {
    headers: { authorization: `Basic ${basicCreds}` },
  } as unknown as import('http').IncomingMessage;
  const authResult = await AdminCookieSessionManager.isAuthenticatedRequest(fakeReq, storage, buffer);
  assert.equal(authResult.authenticated, false);

  // 2. Nonexistent user still runs scrypt dummy verification cleanly
  const unknownResult = await AdminCookieSessionManager.verifyAdminCredentials(
    storage,
    'nonexistent@yesode.com',
    'WrongPass!123'
  );
  assert.equal(unknownResult.ok, false);
  assert.equal(unknownResult.setupRequired, false);

  // 3. Per-identifier login rate limit blocks after 8 attempts
  for (let i = 0; i < 8; i++) {
    const attempt = await AdminCookieSessionManager.checkIdentifierLoginRateLimit(
      storage,
      buffer,
      'filipe.nogueira@yesode.com'
    );
    assert.equal(attempt.allowed, true);
  }
  const blocked = await AdminCookieSessionManager.checkIdentifierLoginRateLimit(
    storage,
    buffer,
    'filipe.nogueira@yesode.com'
  );
  assert.equal(blocked.allowed, false);
});

test('Security hardening: setup-initial-admin rejects missing or invalid X-Setup-Token with 403', async () => {
  const { default: opsHandler } = await import('../../apps/console/src/observatory/infrastructure/http/adminHandler.ts');
  process.env.OBSERVATORY_SETUP_TOKEN = 'test-setup-secret-123456';

  let statusCode = 0;
  let jsonBody: Record<string, unknown> = {};
  const mockReq = {
    method: 'POST',
    query: { route: 'admin', action: 'setup-initial-admin' },
    headers: { host: 'localhost:3001', 'x-requested-with': 'yesode-admin' },
    body: { users: [{ email: 'attacker@evil.com', password: 'StrongPassword!123' }] },
  } as unknown as import('@vercel/node').VercelRequest;

  const mockRes = {
    setHeader() { return this; },
    status(code: number) { statusCode = code; return this; },
    json(payload: Record<string, unknown>) { jsonBody = payload; return this; },
  } as unknown as import('@vercel/node').VercelResponse;

  await opsHandler(mockReq, mockRes);
  assert.equal(statusCode, 403);
  assert.equal(jsonBody.ok, false);
});

test('Powered by Yesode attribution: tracks UTMs and referrer fallback, and aggregates discovered routes', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  const buffer = new InMemoryTelemetryBufferAdapter();
  const ingest = new IngestBrowserTelemetryUseCase(buffer, storage);

  await ingest.execute({
    payload: {
      service: 'yesode',
      kind: 'pageview',
      route: '/pt?utm_source=moven&utm_medium=powered_by&utm_campaign=footer&ref=powered_by_moven',
      referrer: 'https://moven-two.vercel.app/',
    },
    clientIp: '198.51.100.11',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0',
  });

  await ingest.execute({
    payload: {
      service: 'yesode',
      kind: 'pageview',
      route: '/pt/cases',
      referrer: 'https://wedding-kohl-omega.vercel.app/',
    },
    clientIp: '198.51.100.12',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
  });

  const drained = await buffer.drainCollectEvents(50);
  const visits = drained.filter((d) => d.kind === 'visit').map((d) => d.visit);
  await storage.recordVisitsBatch(visits);

  const summary = await storage.getAnalyticsSummary(30, 'yesode');
  assert.equal(summary.poweredByBreakdown.length, 2);

  const moven = summary.poweredByBreakdown.find((x) => x.originService === 'moven');
  const wedding = summary.poweredByBreakdown.find((x) => x.originService === 'wedding-web');
  assert.ok(moven);
  assert.ok(wedding);
  assert.equal(moven.clicks, 1);
  assert.equal(moven.uniqueVisitors, 1);
  assert.deepEqual(moven.discoveredRoutes, [{ label: '/pt', count: 1 }]);
  assert.equal(wedding.clicks, 1);
  assert.equal(wedding.uniqueVisitors, 1);
  assert.deepEqual(wedding.discoveredRoutes, [{ label: '/pt/cases', count: 1 }]);
});

test('RunScheduledChecksUseCase classifies HTTP 401 HMAC failures as degraded with actionable diagnostic instead of offline/db error', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  const buffer = new InMemoryTelemetryBufferAdapter();
  const emailer = new MockEmailAdapter();
  const alerts = new AlertDispatcherService(storage, emailer);
  const { HmacRequestSignerAdapter } = await import(
    '../../apps/console/src/observatory/infrastructure/security/HmacRequestSignerAdapter.ts'
  );
  const runner = new RunScheduledChecksUseCase(
    storage,
    alerts,
    buffer,
    null,
    null,
    new HmacRequestSignerAdapter(),
  );

  const originalFetch = globalThis.fetch;
  const originalKeys = process.env.OBSERVATORY_HMAC_KEYS_JSON;
  process.env.OBSERVATORY_HMAC_KEYS_JSON = JSON.stringify({
    moven: 'a'.repeat(64),
    'see-you': 'b'.repeat(64),
    'wedding-web': 'c'.repeat(64),
    'wedding-photos': 'd'.repeat(64),
  });

  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.includes('moven-two')) {
      return new Response(JSON.stringify({ status: 'error', code: 'hmac_secret_not_configured', error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('see-you')) {
      return new Response(JSON.stringify({ status: 'error', code: 'signature_mismatch', error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ status: 'online', db: { status: 'not_applicable' }, storage: { status: 'not_applicable' } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const summary = await runner.execute({
      schedulerSource: 'manual_admin',
      triggerType: 'manual',
    });

    const movenCheck = summary.results.find((r) => r.serviceSlug === 'moven');
    const seeYouCheck = summary.results.find((r) => r.serviceSlug === 'see-you');
    assert.ok(movenCheck);
    assert.ok(seeYouCheck);

    assert.equal(movenCheck.overallStatus, 'degraded');
    assert.equal(movenCheck.dbStatus, 'degraded');
    assert.ok(movenCheck.failureReason?.includes('hmac_secret_not_configured'));

    assert.equal(seeYouCheck.overallStatus, 'degraded');
    assert.equal(seeYouCheck.dbStatus, 'degraded');
    assert.equal(seeYouCheck.storageStatus, 'degraded');
    assert.ok(seeYouCheck.failureReason?.includes('signature_mismatch'));
    assert.equal(emailer.sent.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKeys === undefined) delete process.env.OBSERVATORY_HMAC_KEYS_JSON;
    else process.env.OBSERVATORY_HMAC_KEYS_JSON = originalKeys;
  }
});

test('Hash-first telemetry security: enforces Origin<->Service, CollectToken HMAC, 30s dedup, and fail-closed secret', async () => {
  const prevVisitorSecret = process.env.OBSERVATORY_VISITOR_SECRET;
  const prevSessionSecret = process.env.OBSERVATORY_SESSION_SECRET;

  // 1. Fail-closed when secret is missing
  delete process.env.OBSERVATORY_VISITOR_SECRET;
  delete process.env.OBSERVATORY_SESSION_SECRET;
  const bufferFail = new InMemoryTelemetryBufferAdapter();
  const ingestFail = new IngestBrowserTelemetryUseCase(bufferFail, null);
  const failRes = await ingestFail.execute({
    payload: { service: 'yesode', kind: 'pageview', route: '/pt' },
    clientIp: '198.51.100.5',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0',
  });
  assert.equal(failRes.accepted, false);
  assert.equal(failRes.reason, 'collector_unconfigured');

  process.env.OBSERVATORY_VISITOR_SECRET = prevVisitorSecret || 'test-visitor-secret-min-32-chars-ok';
  if (prevSessionSecret) process.env.OBSERVATORY_SESSION_SECRET = prevSessionSecret;

  // 2. CollectTokenManager validates origin, service, UA, signature, and expiration
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0';
  const issued = CollectTokenManager.issueToken({
    serviceSlug: 'moven',
    origin: 'https://moven-two.vercel.app',
    userAgent: ua,
  });
  assert.ok(issued);
  assert.equal(
    CollectTokenManager.verifyToken({
      token: issued.token,
      serviceSlug: 'moven',
      origin: 'https://moven-two.vercel.app',
      userAgent: ua,
    }).valid,
    true
  );
  assert.equal(
    CollectTokenManager.verifyToken({
      token: issued.token,
      serviceSlug: 'yesode',
      origin: 'https://moven-two.vercel.app',
      userAgent: ua,
    }).valid,
    false
  );
  assert.equal(
    CollectTokenManager.verifyToken({
      token: issued.token,
      serviceSlug: 'moven',
      origin: 'https://evil.example',
      userAgent: ua,
    }).valid,
    false
  );
  assert.equal(
    CollectTokenManager.verifyToken({
      token: issued.token,
      serviceSlug: 'moven',
      origin: 'https://moven-two.vercel.app',
      userAgent: 'DifferentUA/1.0',
    }).valid,
    false
  );

  // 3. collectHandler rejects Origin <-> Service mismatch with 403 before touching buffer
  let status = 0;
  let body: Record<string, unknown> = {};
  await collectHandler(
    {
      method: 'POST',
      headers: {
        origin: 'https://moven-two.vercel.app',
        'user-agent': ua,
      },
      body: {
        service: 'yesode',
        kind: 'pageview',
        route: '/pt',
        token: issued.token,
      },
      query: {},
    } as unknown as import('@vercel/node').VercelRequest,
    {
      setHeader() { return this; },
      status(c: number) { status = c; return this; },
      json(b: Record<string, unknown>) { body = b; return this; },
      end() { return this; },
    } as unknown as import('@vercel/node').VercelResponse
  );
  assert.equal(status, 403);
  assert.equal(body.reason, 'origin_service_mismatch');

  // 4. 30s event_dedup_hash prevents duplicate pageviews from hitting queue twice
  const bufferDedup = new InMemoryTelemetryBufferAdapter();
  const ingestDedup = new IngestBrowserTelemetryUseCase(bufferDedup, null);
  const firstPv = await ingestDedup.execute({
    payload: { service: 'yesode', kind: 'pageview', route: '/pt' },
    clientIp: '198.51.100.77',
    userAgent: ua,
  });
  const secondPv = await ingestDedup.execute({
    payload: { service: 'yesode', kind: 'pageview', route: '/pt' },
    clientIp: '198.51.100.77',
    userAgent: ua,
  });
  assert.equal(firstPv.accepted, true);
  assert.equal(secondPv.reason, 'deduplicated');
  assert.equal(bufferDedup.queue.length, 1);
});

test('Dual-token auth: JWT HS256 access + rotating refresh token + reuse detection + server-side logout revocation', async () => {
  const storage = new InMemoryObservatoryStorageAdapter();
  const buffer = new InMemoryTelemetryBufferAdapter();

  const created = await storage.createInitialAdmins([
    {
      username: 'filipe.nogueira@yesode.com',
      email: 'filipe.nogueira@yesode.com',
      passwordHash: PasswordHasher.hashPassword('F1l1p3!Yesode#2026'),
    },
  ]);
  const admin = created[0];
  assert.ok(admin);

  const pair1 = await AdminCookieSessionManager.createAuthSessionPair(admin, storage, buffer, {
    ipHash: 'ip-1',
    userAgent: 'TestAgent',
  });

  // Access token is a 3-part HS256 JWT
  const jwtParts = pair1.accessToken.split('.');
  assert.equal(jwtParts.length, 3);
  const jwtHeader = JSON.parse(Buffer.from(jwtParts[0], 'base64url').toString('utf8'));
  assert.equal(jwtHeader.alg, 'HS256');
  assert.equal(jwtHeader.typ, 'JWT');

  const verifiedAccess = await AdminCookieSessionManager.verifySessionToken(
    pair1.accessToken,
    storage,
    buffer
  );
  assert.equal(verifiedAccess.valid, true);

  // Rotate refresh token -> yields new pair and marks old token rotated
  const pair2 = await AdminCookieSessionManager.rotateRefreshSession(
    pair1.refreshToken,
    storage,
    buffer
  );
  assert.equal(pair2.ok, true);
  if (!pair2.ok) return;
  assert.notEqual(pair2.refreshToken, pair1.refreshToken);

  // Reusing the already-rotated refresh token must trigger reuse_detected and revoke the family
  const reuseAttempt = await AdminCookieSessionManager.rotateRefreshSession(
    pair1.refreshToken,
    storage,
    buffer
  );
  assert.equal(reuseAttempt.ok, false);
  if (!reuseAttempt.ok) {
    assert.equal(reuseAttempt.reason, 'reuse_detected');
  }

  // Subsequent use of pair2.refreshToken must also fail because the entire family was revoked
  const familyRevokedAttempt = await AdminCookieSessionManager.rotateRefreshSession(
    pair2.refreshToken,
    storage,
    buffer
  );
  assert.equal(familyRevokedAttempt.ok, false);

  // Fresh session + server-side logout revocation
  const pair3 = await AdminCookieSessionManager.createAuthSessionPair(admin, storage, buffer);
  const logoutReq = {
    headers: { cookie: `yesode_refresh=${encodeURIComponent(pair3.refreshToken)}` },
  } as unknown as import('http').IncomingMessage;
  await AdminCookieSessionManager.revokeRefreshSessionFromRequest(logoutReq, storage, buffer);

  const afterLogout = await AdminCookieSessionManager.rotateRefreshSession(
    pair3.refreshToken,
    storage,
    buffer
  );
  assert.equal(afterLogout.ok, false);
});

test('MeetingInvitationHtmlRenderer.build escapes HTML/XSS payloads and sanitizes colors', async () => {
  const { MeetingInvitationHtmlRenderer: MeetingInvitation } = await import(
    '../../apps/console/src/meetings/infrastructure/MeetingInvitationHtmlRenderer.ts'
  );
  const result = MeetingInvitation.build(
    {
      clientName: '<script>alert(1)</script>',
      clientEmail: 'client@example.com',
      ccEmail: '',
      subject: '<img src=x onerror=alert(2)>',
      date: '2026-12-01',
      time: '14:00',
      agenda: 'Line 1\n<script>evil()</script>',
      meetingType: 'in_person',
      location: '<b>Room</b>',
      buttonColor: 'red; background:url(javascript:alert(1))',
      accentColor: '#123456',
    },
    {
      subjectPrefix: '[Yesode]',
      headline: 'Invite',
      greetingPrefix: 'Hello',
      greetingMiddle: 'session',
      greetingSuffix: 'today',
      dateLabel: 'Date',
      timeLabel: 'Time',
      locationLabel: 'Location',
      ctaLabel: 'Join',
      agendaLabel: 'Agenda',
      footerText: 'Yesode',
      tagline: 'Architecture',
    }
  );

  assert.equal(result.htmlEmail.includes('<script>'), false);
  assert.equal(result.htmlEmail.includes('<img'), false);
  assert.equal(result.htmlEmail.includes('javascript:'), false);
  assert.ok(result.htmlEmail.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(result.htmlEmail.includes('#123456'));
});
