import type { Folder } from './mailbox';

export interface MailSession {
  authenticated: boolean;
  email?: string;
  name?: string;
  csrfToken?: string;
  mailbox?: string;
  reason?: 'expired' | 'forbidden';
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

export class MailRequestError extends Error {
  constructor(readonly status: number, readonly code?: string, readonly retryAt?: number) {
    super('Mail request failed');
  }
}

async function mailFetch(path: string, options: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    const timeout = AbortSignal.timeout(25_000);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    response = await fetch(path, { credentials: 'same-origin', ...options, signal });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new MailRequestError(0);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const after = response.headers.get('Retry-After');
    const retryAt = after && /^\d+$/.test(after) ? Date.now() + Number(after) * 1000 : Date.parse(after ?? '');
    throw new MailRequestError(response.status, body?.error, Number.isFinite(retryAt) ? retryAt : undefined);
  }
  return response;
}

export function mailErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof MailRequestError) {
    if (error.status === 401) return 'Sua sessão expirou.';
    if (error.status === 0 || error.status >= 500) return 'Serviço temporariamente indisponível.';
    if (error.status === 429) return 'Muitas solicitações. Aguarde um momento e tente novamente.';
    if (error.status === 409) return 'Este rascunho mudou em outra janela. Reabra a versão salva.';
    if (error.status === 403) return 'Você não tem permissão para esta ação.';
  }
  return fallback;
}

export async function getSession(signal?: AbortSignal): Promise<MailSession> {
  const res = await mailFetch('/api/auth/session', { signal }).catch(cause => {
    if (cause instanceof MailRequestError && (cause.status === 401 || cause.status === 403)) return cause.status;
    throw cause;
  });
  if (res === 401) return { authenticated: false, reason: 'expired' };
  if (res === 403) return { authenticated: false, reason: 'forbidden' };
  const session = await res.json().catch(() => null);
  if (typeof session?.authenticated !== 'boolean' || (session.authenticated && !session.csrfToken)) {
    throw new MailRequestError(502);
  }
  return session as MailSession;
}

export async function beginLogin(): Promise<string> {
  const response = await mailFetch('/api/auth/login?mode=json');
  const payload = await response.json().catch(() => null);
  const target = URL.parse(payload?.authorizationUrl ?? '');
  if (!target || target.protocol !== 'https:') throw new MailRequestError(502);
  return target.href;
}

export async function logout(csrfToken: string): Promise<void> {
  await mailFetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-CSRF-TOKEN': csrfToken },
  });
}

export const MESSAGE_PAGE_SIZE = 25;

export async function listMessages(folder: Folder, before?: number, signal?: AbortSignal): Promise<MailRow[]> {
  const query = new URLSearchParams({ folder, limit: String(MESSAGE_PAGE_SIZE) });
  if (before !== undefined) query.set('before', String(before));
  const response = await mailFetch(`/api/mail/messages?${query}`, { signal });
  return await response.json() as MailRow[];
}

export async function readMessage(itemId: string, signal?: AbortSignal): Promise<StoredMailDetail> {
  const response = await mailFetch(`/api/mail/messages/${encodeURIComponent(itemId)}`, { signal });
  return await response.json() as StoredMailDetail;
}

export async function updateMessageView(
  itemId: string,
  folder: Folder,
  read: boolean,
  csrfToken: string,
): Promise<void> {
  await mailFetch(`/api/mail/messages/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify({ folder, read }),
  });
}

export interface SavedDraft {
  id: string;
  revision: number;
  draft: { recipient: string; subject: string; body: string; reply_to: string | null };
}

export async function listDrafts(signal?: AbortSignal): Promise<string[]> {
  const response = await mailFetch('/api/mail/drafts', { signal });
  return await response.json() as string[];
}

export async function readDraft(id: string, signal?: AbortSignal): Promise<SavedDraft> {
  const response = await mailFetch(`/api/mail/drafts/${encodeURIComponent(id)}`, { signal });
  return await response.json() as SavedDraft;
}

export async function deleteDraft(id: string, revision: number, csrfToken: string): Promise<void> {
  await mailFetch(`/api/mail/drafts/${encodeURIComponent(id)}?revision=${revision}`, {
    method:'DELETE', credentials:'same-origin', headers:{'X-CSRF-TOKEN':csrfToken},
  });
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
  const res = await mailFetch(`/api/mail/drafts/${encodeURIComponent(draftId)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify({ revision, recipient, subject, body, replyTo: replyTo ?? null }),
  });
  return (await res.json()) as { id: string; revision: number };
}

export interface AcceptedMail {
  messageId: string;
  status: 'Queued' | 'Processing' | 'Sent';
}

export async function sendMail(
  idempotencyKey: string,
  to: string,
  subject: string,
  body: string,
  csrfToken: string,
  replyTo?: string,
): Promise<AcceptedMail> {
  const res = await mailFetch('/api/mail/send', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify({ idempotencyKey, to, subject, body, replyTo: replyTo ?? null }),
  });
  const result = await res.json().catch(() => null);
  if (result?.status === 'Suppressed') throw new MailRequestError(422, 'recipient_suppressed');
  if (res.status !== 202 || !['Queued', 'Processing', 'Sent'].includes(result?.status) ||
      typeof result.messageId !== 'string' || !/^[0-9a-f-]{36}$/i.test(result.messageId)) {
    throw new MailRequestError(502, 'unconfirmed_send');
  }
  return result as AcceptedMail;
}

export interface AccessRequestPayload {
  name: string;
  email: string;
  companyName?: string;
  message?: string;
  website?: string;
}

export async function submitAccessRequest(payload: AccessRequestPayload): Promise<void> {
  await mailFetch('/api/public/access-request', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function listDomainPolicies(signal?: AbortSignal): Promise<DomainPoliciesOverview> {
  const res = await mailFetch('/api/mail/domain-policies', { signal });
  return (await res.json()) as DomainPoliciesOverview;
}

export async function decideDomainPolicy(
  domain: string,
  decision: 'approve' | 'block',
  csrfToken: string,
  includeSubdomains?: boolean,
): Promise<DomainDecisionResult> {
  const res = await mailFetch(`/api/mail/domain-policies/${encodeURIComponent(domain)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify(
      includeSubdomains === undefined ? { decision } : { decision, includeSubdomains },
    ),
  });
  return (await res.json()) as DomainDecisionResult;
}
