import type { Folder } from './mailbox';

export interface MailSession {
  authenticated: boolean;
  email?: string;
  name?: string;
  csrfToken?: string;
  mailbox?: string;
}

export interface MailRow {
  id: string;
  cursor: number;
  read: boolean;
  sender: string;
  subject: string;
}

export interface StoredMailDetail {
  id: string;
  fromAddress: string;
  senderDomain?: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  folder?: Folder;
  receivedAtUtc?: string;
  replyToAddress?: string;
}

export interface DomainPolicyRow {
  domain: string;
  includeSubdomains: boolean;
  status: 'official' | 'approved' | 'pending' | 'blocked';
  category?: string | null;
  pendingMessageCount: number;
  lastSeenAt?: string | null;
  decidedAt?: string | null;
}

export interface DomainPoliciesOverview {
  sendProfile: 'standard' | 'no_reply';
  policies: DomainPolicyRow[];
}

export interface DomainDecisionResult {
  domain: string;
  status: string;
  movedMessages: number;
}

export async function getSession(): Promise<MailSession> {
  const res = await fetch('/api/auth/session', { credentials: 'include' });
  if (!res.ok) return { authenticated: false };
  return (await res.json()) as MailSession;
}

export async function logout(csrfToken: string): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-CSRF-TOKEN': csrfToken },
  });
}

export async function listMessages(folder: Folder, limit = 25): Promise<MailRow[]> {
  const res = await fetch(`/api/mail/messages?folder=${encodeURIComponent(folder)}&limit=${limit}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as MailRow[];
}

export async function readMessage(itemId: string): Promise<StoredMailDetail> {
  const res = await fetch(`/api/mail/messages/${encodeURIComponent(itemId)}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as StoredMailDetail;
}

export async function updateMessageView(
  itemId: string,
  folder: Folder,
  read: boolean,
  csrfToken: string,
): Promise<void> {
  const res = await fetch(`/api/mail/messages/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify({ folder, read }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export interface SavedDraft {
  id: string;
  revision: number;
  draft: { recipient: string; subject: string; body: string; reply_to: string | null };
}

export async function listDrafts(): Promise<string[]> {
  const response = await fetch('/api/mail/drafts', {credentials:'same-origin'});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json() as string[];
}

export async function readDraft(id: string): Promise<SavedDraft> {
  const response = await fetch(`/api/mail/drafts/${encodeURIComponent(id)}`, {credentials:'same-origin'});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json() as SavedDraft;
}

export async function deleteDraft(id: string, revision: number, csrfToken: string): Promise<void> {
  const response = await fetch(`/api/mail/drafts/${encodeURIComponent(id)}?revision=${revision}`, {
    method:'DELETE', credentials:'same-origin', headers:{'X-CSRF-TOKEN':csrfToken},
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
}

export async function saveDraft(
  draftId: string,
  revision: number,
  recipient: string,
  subject: string,
  body: string,
  csrfToken: string,
  replyTo?: string,
): Promise<{ id: string; revision: number }> {
  const res = await fetch(`/api/mail/drafts/${encodeURIComponent(draftId)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify({ revision, recipient, subject, body, replyTo: replyTo ?? null }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as { id: string; revision: number };
}

export async function sendMail(
  idempotencyKey: string,
  to: string,
  subject: string,
  body: string,
  csrfToken: string,
  replyTo?: string,
): Promise<void> {
  const res = await fetch('/api/mail/send', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify({ idempotencyKey, to, subject, body, replyTo: replyTo ?? null }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { status } = await res.json() as {status: string};
  if (status === 'Suppressed') throw new Error('recipient_suppressed');
}

export interface AccessRequestPayload {
  name: string;
  email: string;
  companyName?: string;
  message?: string;
  website?: string;
}

export async function submitAccessRequest(payload: AccessRequestPayload): Promise<void> {
  const res = await fetch('/api/public/access-request', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
}

export async function listDomainPolicies(): Promise<DomainPoliciesOverview> {
  const res = await fetch('/api/mail/domain-policies', { credentials: 'include' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as DomainPoliciesOverview;
}

export async function decideDomainPolicy(
  domain: string,
  decision: 'approve' | 'block',
  csrfToken: string,
  includeSubdomains?: boolean,
): Promise<DomainDecisionResult> {
  const res = await fetch(`/api/mail/domain-policies/${encodeURIComponent(domain)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify(
      includeSubdomains === undefined ? { decision } : { decision, includeSubdomains },
    ),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as DomainDecisionResult;
}
