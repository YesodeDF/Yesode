import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { Lead } from '../../apps/site/src/leads/domain/Lead.ts';
import { DomainError } from '../../apps/site/src/leads/domain/LeadErrors.ts';
import { LeadEmailHtmlRenderer } from '../../apps/site/src/leads/infrastructure/email/LeadEmailHtmlRenderer.ts';
import { resolveLeadNotifyRecipients } from '../../apps/site/src/leads/infrastructure/http/leadsHandler.ts';
import { ensureInternalOsSchema } from '../../apps/console/src/internal-os/InternalOsSchemaBootstrap.ts';
import { CrmRepository } from '../../apps/console/src/crm/CrmRepository.ts';
import type { SqlRunner } from '../../apps/console/src/observatory/domain/repositories/ObservatoryRepository.ts';

test('Lead.create: accepts personal email providers (Gmail, Hotmail, Outlook, iCloud) and corporate emails', () => {
  for (const email of [
    'filipe@gmail.com',
    'cliente@hotmail.com',
    'diretoria@outlook.com',
    'fundador@icloud.com',
    'contato@empresa.com.br',
  ]) {
    const lead = Lead.create({ name: 'Filipe Nogueira', email, company: 'Yesode' });
    assert.equal(lead.email.value, email);
  }

  assert.throws(
    () => Lead.create({ name: 'Filipe Nogueira', email: 'email-invalido', company: 'Yesode' }),
    (err: unknown) => err instanceof DomainError && err.code === 'validation_email_invalid'
  );
});

test('LeadEmailHtmlRenderer: renders Console-style HTML card in pt, en, and es with XSS escaping', () => {
  const ptEmail = LeadEmailHtmlRenderer.buildLeadConfirmation({
    name: 'Filipe <script>alert(1)</script>',
    email: 'filipe@gmail.com',
    company: 'Teste & Co',
    locale: 'pt-BR',
  });
  assert.match(ptEmail.subject, /Recebemos sua solicitação/);
  assert.match(ptEmail.html, /#FBF5F2/);
  assert.match(ptEmail.html, /#000022/);
  assert.match(ptEmail.html, /#E28413/);
  assert.ok(!ptEmail.html.includes('<script>alert(1)</script>'));
  assert.match(ptEmail.html, /&lt;script&gt;alert\(1\)&lt;(?:\/|&#x2F;)script&gt;/);

  const enEmail = LeadEmailHtmlRenderer.buildLeadConfirmation({
    name: 'John Doe',
    email: 'john@outlook.com',
    company: 'Acme Inc',
    locale: 'en-US',
  });
  assert.match(enEmail.subject, /We received your technical diagnosis request/);
  assert.match(enEmail.html, /Hello <strong>John Doe<\/strong>/);

  const esEmail = LeadEmailHtmlRenderer.buildLeadConfirmation({
    name: 'Carlos',
    email: 'carlos@gmail.com',
    company: 'Empresa SA',
    locale: 'es',
  });
  assert.match(esEmail.subject, /Recibimos tu solicitud/);
  assert.match(esEmail.html, /Hola <strong>Carlos<\/strong>/);

  const alertEmail = LeadEmailHtmlRenderer.buildInternalAlert({
    name: 'Filipe',
    email: 'filipe@gmail.com',
    company: 'Moven',
    attribution: 'google · cpc',
    timestamp: '16/12/2026 12:40',
  });
  assert.equal(alertEmail.subject, '[YESODE] Novo Lead: Moven');
  assert.match(alertEmail.html, /Novo Lead Capturado/);
  assert.match(alertEmail.html, /google · cpc/);
});

test('LeadEmailHtmlRenderer.resolveLocale: resolves body locale first, then Accept-Language, defaulting to pt', () => {
  assert.equal(LeadEmailHtmlRenderer.resolveLocale('en-US', 'pt-BR,pt;q=0.9'), 'en');
  assert.equal(LeadEmailHtmlRenderer.resolveLocale(null, 'es-ES,es;q=0.9,en;q=0.8'), 'es');
  assert.equal(LeadEmailHtmlRenderer.resolveLocale(null, null), 'pt');
});

test('resolveLeadNotifyRecipients: parses LEADS_NOTIFY_TO, falls back to OBSERVATORY_ALERT_TO and defaults', () => {
  assert.deepEqual(
    resolveLeadNotifyRecipients({
      LEADS_NOTIFY_TO: 'filipe.nogueira@yesode.com, davi@yesode.com; invalid',
    }),
    ['filipe.nogueira@yesode.com', 'davi@yesode.com']
  );

  assert.deepEqual(
    resolveLeadNotifyRecipients({ OBSERVATORY_ALERT_TO: 'alerts@yesode.com' }),
    ['alerts@yesode.com']
  );

  assert.deepEqual(resolveLeadNotifyRecipients({}), ['filipe@yesode.com', 'davi@yesode.com']);
});

test('Site -> Console CRM ingest (PGlite): persists site lead with utmMedium, landingPage, and delivery status', async () => {
  const pg = new PGlite();
  const sql: SqlRunner = {
    query: async (text: string, params: unknown[] = []) => {
      const res = await pg.query(text, params);
      return res.rows as Record<string, unknown>[];
    },
  };

  await ensureInternalOsSchema(sql);
  const crm = new CrmRepository(sql);

  const ingested = await crm.ingestLeadIdempotent({
    idempotencyKey: 'site-lead-key-123456',
    name: 'Filipe Teste',
    email: 'filipe@gmail.com',
    companyName: 'Yesode Test',
    source: 'site_form',
    utmSource: 'google',
    utmMedium: 'organic',
    utmCampaign: 'footer',
    landingPage: '/pt',
  });

  assert.equal(ingested.deduplicated, false);
  await crm.markLeadEmailDelivery(ingested.lead.id, 'sent');

  const listed = await crm.listLeads({ search: 'filipe@gmail.com' });
  assert.equal(listed.items.length, 1);
  assert.equal(listed.items[0].source, 'site_form');
  assert.equal(listed.items[0].utmMedium, 'organic');
  assert.equal(listed.items[0].landingPage, '/pt');
  assert.equal(listed.items[0].emailDeliveryStatus, 'sent');

  await pg.close();
});
