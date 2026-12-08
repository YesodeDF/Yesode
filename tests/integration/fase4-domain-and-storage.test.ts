import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertProjectTransition,
  assertTaskTransition,
} from '../../apps/console/src/projects/domain/Project.ts';
import { MeetingSchedule } from '../../apps/console/src/meetings/domain/MeetingInvitation.ts';
import {
  InMemoryPortalStorageProvider,
  resolvePortalStorageFromEnv,
} from '../../apps/portal/src/storage/PortalStorageProvider.ts';

test('Fase 4 Delivery Domain: Project and Task enforce valid lifecycle transitions', () => {
  assertProjectTransition('planned', 'active');
  assertProjectTransition('active', 'completed');
  assert.throws(() => assertProjectTransition('completed', 'active'), /Invalid project status/);
  assert.throws(() => assertProjectTransition('cancelled', 'planned'), /Invalid project status/);

  assertTaskTransition('todo', 'in_progress');
  assertTaskTransition('in_progress', 'done');
  assert.throws(() => assertTaskTransition('cancelled', 'done'), /Invalid task status/);
});

test('Fase 4 Meetings Domain: MeetingSchedule validates subject and builds Meet link cleanly without HTML', () => {
  assert.throws(
    () =>
      MeetingSchedule.create({
        clientName: 'Ana',
        clientEmail: 'ana@empresa.com',
        ccEmail: '',
        subject: '   ',
        date: '2026-12-20',
        time: '15:00',
        agenda: '',
        meetingType: 'online',
        location: '',
        buttonColor: '#111827',
        accentColor: '#F59E0B',
      }),
    /Meeting subject is required/,
  );

  const schedule = MeetingSchedule.create({
    clientName: 'Ana',
    clientEmail: 'ana@empresa.com',
    ccEmail: '',
    subject: 'Arquitetura R2',
    date: '2026-12-20',
    time: '15:00',
    agenda: 'Alinhamento',
    meetingType: 'online',
    location: '',
    buttonColor: '#111827',
    accentColor: '#F59E0B',
  });
  assert.equal(schedule.formattedDate, '20/12/2026');
  assert.ok(schedule.meetLink?.startsWith('https://meet.google.com/'));
});

test('Fase 4 Portal Storage: fails closed in production without R2 credentials and allows InMemory in dev/test', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevR2 = process.env.R2_ACCOUNT_ID;
  const prevAllow = process.env.PORTAL_ALLOW_IN_MEMORY_STORAGE;

  delete process.env.R2_ACCOUNT_ID;
  delete process.env.PORTAL_ALLOW_IN_MEMORY_STORAGE;

  try {
    process.env.NODE_ENV = 'test';
    assert.ok(resolvePortalStorageFromEnv() instanceof InMemoryPortalStorageProvider);

    process.env.NODE_ENV = 'production';
    assert.throws(() => resolvePortalStorageFromEnv(), /Portal durable storage requires R2 credentials/);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevR2 !== undefined) process.env.R2_ACCOUNT_ID = prevR2;
    if (prevAllow === undefined) delete process.env.PORTAL_ALLOW_IN_MEMORY_STORAGE;
    else process.env.PORTAL_ALLOW_IN_MEMORY_STORAGE = prevAllow;
  }
});
