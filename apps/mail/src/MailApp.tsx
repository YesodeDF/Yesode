import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Compass,
  FilePenLine,
  Inbox,
  LogOut,
  Mail,
  MailOpen,
  Menu,
  PenLine,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { ensureAddress, type Folder } from './mailbox';
import {
  decideDomainPolicy,
  deleteDraft,
  getSession,
  listDomainPolicies,
  listDrafts,
  readDraft,
  listMessages,
  logout,
  readMessage,
  saveDraft,
  sendMail,
  updateMessageView,
  type DomainPoliciesOverview,
  type MailRow,
  type MailSession,
  type StoredMailDetail,
  type SavedDraft,
} from './api';
import { MailLanding } from './components/MailLanding';
import { DomainPoliciesModal } from './components/DomainPoliciesModal';
import {
  MessageDetailSkeleton,
  MessageListSkeleton,
  ShellSkeleton,
} from './components/MailSkeletons';
import {
  GuidedTourCard,
  MAIL_TOUR_STEPS,
  WelcomeConsentModal,
} from './components/WelcomeTour';

const FOLDERS: Array<{ key: Folder; label: string; Icon: typeof Inbox }> = [
  { key: 'inbox', label: 'Entrada', Icon: Inbox },
  { key: 'requests', label: 'Solicitações', Icon: ShieldAlert },
  { key: 'sent', label: 'Enviados', Icon: Send },
  { key: 'archive', label: 'Arquivo', Icon: Archive },
  { key: 'trash', label: 'Lixeira', Icon: Trash2 },
];

function initialsFrom(value: string): string {
  const clean = value.split('@')[0].replace(/[._-]+/g, ' ').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'YM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function avatarTone(value: string): string {
  let hash = 0;
  for (let i = 0; i < value.length; i++) hash = (hash * 31 + value.charCodeAt(i)) | 0;
  const tones = ['tone-amber', 'tone-navy', 'tone-sage', 'tone-clay'];
  return tones[Math.abs(hash) % tones.length];
}

function formatDate(raw?: string): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function consentStorageKey(email: string): string {
  return `yesode_mail_onboarding_v1:${email.toLowerCase()}`;
}

export function MailApp() {
  const [session, setSession] = useState<MailSession | null>(null);
  const [folder, setFolder] = useState<Folder>('inbox');
  const [showDrafts, setShowDrafts] = useState(false);
  const [showFolders, setShowFolders] = useState(false);
  const [drafts, setDrafts] = useState<SavedDraft[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [sending, setSending] = useState(false);
  const sendInFlight = useRef(false);
  const lastSend = useRef<{ payload: string; key: string } | null>(null);
  const [rows, setRows] = useState<MailRow[]>([]);
  const [selected, setSelected] = useState<StoredMailDetail | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [draftId, setDraftId] = useState<string>(() => crypto.randomUUID());
  const [draftRev, setDraftRev] = useState(0);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<string | undefined>(undefined);
  const [showWelcome, setShowWelcome] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [domainOverview, setDomainOverview] = useState<DomainPoliciesOverview | null>(null);
  const [showDomains, setShowDomains] = useState(false);
  const [loadingDomains, setLoadingDomains] = useState(false);
  const [busyDomain, setBusyDomain] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const loadDomainPolicies = useCallback(async () => {
    setLoadingDomains(true);
    try {
      const overview = await listDomainPolicies();
      setDomainOverview(overview);
    } catch {
      // Non-fatal on initial load; sidebar/badge falls back gracefully.
    } finally {
      setLoadingDomains(false);
    }
  }, []);

  useEffect(() => {
    void getSession()
      .then(setSession)
      .catch(() => setSession({ authenticated: false }));
  }, []);

  useEffect(() => {
    if (!session?.authenticated) return;
    void loadDomainPolicies();
  }, [session?.authenticated, loadDomainPolicies]);

  useEffect(() => {
    if (!session?.authenticated || !session.email) return;
    try {
      const done = window.localStorage.getItem(consentStorageKey(session.email));
      if (!done) setShowWelcome(true);
    } catch {
      setShowWelcome(false);
    }
  }, [session?.authenticated, session?.email]);

  const loadFolder = useCallback(async (targetFolder: Folder, isDrafts: boolean) => {
    setLoadingList(true);
    setError('');
    try {
      if (isDrafts) {
        const ids = await listDrafts();
        const items = await Promise.all(ids.map(readDraft));
        setDrafts(items);
      } else {
        const data = await listMessages(targetFolder);
        setRows(data);
      }
    } catch {
      setError('Não foi possível carregar as mensagens.');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (!session?.authenticated) return;
    void loadFolder(folder, showDrafts);
  }, [session?.authenticated, folder, showDrafts, loadFolder]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (onlyUnread && row.read) return false;
      if (!q) return true;
      return (
        row.sender.toLowerCase().includes(q) || row.subject.toLowerCase().includes(q)
      );
    });
  }, [rows, searchQuery, onlyUnread]);

  const filteredDrafts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return drafts;
    return drafts.filter(
      (item) =>
        item.draft.subject.toLowerCase().includes(q) ||
        item.draft.recipient.toLowerCase().includes(q),
    );
  }, [drafts, searchQuery]);

  if (!session) {
    return <ShellSkeleton />;
  }

  if (!session.authenticated || !session.csrfToken) {
    return <MailLanding />;
  }

  const csrf = session.csrfToken;
  const userEmail = session.email || session.name || 'Membro';
  const mailboxLabel = session.mailbox || 'social@yesode.com';

  function persistOnboardingDone() {
    try {
      window.localStorage.setItem(consentStorageKey(userEmail), new Date().toISOString());
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  async function openMessage(id: string) {
    setLoadingDetail(true);
    setSelected(null);
    setNotice('');
    try {
      const detail = await readMessage(id);
      setSelected(detail);
      if (rows.some((row) => row.id === id && !row.read)) {
        await updateMessageView(id, folder, true, csrf);
        setRows((items) => items.map((row) => (row.id === id ? { ...row, read: true } : row)));
      }
      setError('');
    } catch {
      setError('Falha ao abrir a mensagem.');
    } finally {
      setLoadingDetail(false);
    }
  }

  function openComposer(reply?: StoredMailDetail) {
    setDraftId(crypto.randomUUID());
    setDraftRev(0);
    lastSend.current = null;
    setTo(reply?.replyToAddress ?? '');
    setSubject(reply ? `Re: ${reply.subject.replace(/^Re:\s*/i, '')}` : '');
    setBody('');
    setReplyTo(reply?.id);
    dialog.current?.showModal();
  }

  function editDraft(item: SavedDraft) {
    setDraftId(item.id);
    setDraftRev(item.revision);
    setTo(item.draft.recipient);
    setSubject(item.draft.subject);
    setBody(item.draft.body);
    setReplyTo(item.draft.reply_to ?? undefined);
    lastSend.current = null;
    dialog.current?.showModal();
  }

  async function handleSaveDraft() {
    try {
      const res = await saveDraft(draftId, draftRev, to, subject, body, csrf, replyTo);
      setDraftRev(res.revision);
      setNotice('Rascunho salvo.');
      if (showDrafts) setDrafts(await Promise.all((await listDrafts()).map(readDraft)));
    } catch {
      setError('Falha ao salvar rascunho.');
    }
  }

  async function handleSend() {
    const normalized = ensureAddress(to);
    if (!normalized || !body.trim()) {
      setError('Informe um destinatário válido e o conteúdo da mensagem.');
      return;
    }
    if (sendInFlight.current) return;
    sendInFlight.current = true;
    setSending(true);
    const title = subject.trim() || '(Sem assunto)';
    const payload = JSON.stringify([normalized, title, body, replyTo]);
    if (lastSend.current?.payload !== payload) {
      lastSend.current = { payload, key: crypto.randomUUID() };
    }
    try {
      await sendMail(lastSend.current.key, normalized, title, body, csrf, replyTo);
      dialog.current?.close();
      setNotice('Mensagem enfileirada para envio.');
      if (draftRev > 0) {
        try {
          await deleteDraft(draftId, draftRev, csrf);
          setDrafts((items) => items.filter((item) => item.id !== draftId));
        } catch {
          setNotice('Mensagem enfileirada. O rascunho continua disponível.');
        }
      }
      if (!showDrafts) await loadFolder(folder, false);
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'recipient_suppressed'
          ? 'Este destinatário está bloqueado para envio.'
          : 'Falha ao enviar mensagem.',
      );
    } finally {
      sendInFlight.current = false;
      setSending(false);
    }
  }

  async function moveSelected(target: Folder) {
    if (!selected) return;
    try {
      await updateMessageView(selected.id, target, true, csrf);
      setSelected(null);
      setNotice(`Mensagem movida para ${FOLDERS.find((f) => f.key === target)?.label ?? target}.`);
      await loadFolder(folder, false);
    } catch {
      setError('Falha ao atualizar pasta da mensagem.');
    }
  }

  async function markUnread() {
    if (!selected) return;
    try {
      await updateMessageView(selected.id, folder, false, csrf);
      setRows((items) =>
        items.map((row) => (row.id === selected.id ? { ...row, read: false } : row)),
      );
      setSelected(null);
      setNotice('Mensagem marcada como não lida.');
    } catch {
      setError('Falha ao atualizar mensagem.');
    }
  }

  async function handleLogout() {
    await logout(csrf);
    setSession({ authenticated: false });
  }

  async function handleDomainDecision(domain: string, decision: 'approve' | 'block') {
    setBusyDomain(domain);
    setError('');
    try {
      const res = await decideDomainPolicy(domain, decision, csrf);
      setNotice(
        decision === 'approve'
          ? `Domínio ${res.domain} aceito (${res.movedMessages} mensagem(ns) movida(s) para a Entrada).`
          : `Domínio ${res.domain} bloqueado (${res.movedMessages} mensagem(ns) movida(s) para a Lixeira).`,
      );
      if (selected?.senderDomain === res.domain && folder === 'requests') {
        setSelected(null);
      }
      await Promise.all([loadDomainPolicies(), loadFolder(folder, showDrafts)]);
    } catch {
      setError(`Não foi possível atualizar a política do domínio ${domain}.`);
    } finally {
      setBusyDomain(null);
    }
  }

  const activeFolderLabel = showDrafts
    ? 'Rascunhos'
    : FOLDERS.find((pane) => pane.key === folder)?.label ?? 'Entrada';
  const activeCount = showDrafts ? filteredDrafts.length : filteredRows.length;
  const unreadCount = rows.filter((r) => !r.read).length;
  const pendingDomainCount = (domainOverview?.policies ?? []).filter(
    (p) => p.status === 'pending',
  ).length;
  const isNoReply = domainOverview?.sendProfile === 'no_reply';

  return (
    <>
      <div
        className={
          'shell' +
          (showFolders ? ' navigating' : '') +
          (selected || loadingDetail ? ' reading' : '')
        }
      >
        <nav aria-label="Pastas" data-tour="folders">
          <div className="brand">
            <span className="brand-mark brand-mark-sm" aria-hidden="true">
              <Mail size={18} />
            </span>
            <div className="brand-text">
              <strong>
                Yesode <span>Mail</span>
              </strong>
              <small>{mailboxLabel}</small>
            </div>
            <button
              className="phone"
              type="button"
              aria-label="Fechar pastas"
              onClick={() => setShowFolders(false)}
            >
              <X />
            </button>
          </div>

          <button
            type="button"
            className="primary compose"
            data-tour="compose"
            onClick={() => openComposer()}
          >
            <PenLine size={16} /> Nova mensagem
          </button>

          <div className="nav-group">
            {FOLDERS.map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                aria-current={!showDrafts && folder === key ? 'page' : undefined}
                onClick={() => {
                  setShowFolders(false);
                  setRows([]);
                  setShowDrafts(false);
                  setError('');
                  setFolder(key);
                  setSelected(null);
                  setOnlyUnread(false);
                }}
              >
                <Icon size={16} /> {label}
                {!showDrafts && folder === key && key === 'inbox' && unreadCount > 0 && (
                  <small className="nav-badge">{unreadCount}</small>
                )}
                {key === 'requests' && pendingDomainCount > 0 && (
                  <small className="nav-badge nav-badge-warn">{pendingDomainCount}</small>
                )}
              </button>
            ))}
            <button
              type="button"
              aria-current={showDrafts ? 'page' : undefined}
              onClick={() => {
                setSelected(null);
                setError('');
                setShowFolders(false);
                setShowDrafts(true);
                setOnlyUnread(false);
              }}
            >
              <FilePenLine size={16} /> Rascunhos
              {showDrafts && drafts.length > 0 && (
                <small className="nav-badge">{drafts.length}</small>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowFolders(false);
                setShowDomains(true);
                void loadDomainPolicies();
              }}
            >
              <ShieldCheck size={16} /> Domínios permitidos
            </button>
          </div>

          <div className="sidebar-footer">
            {isNoReply && (
              <div className="noreply-pill" title="Envios liberados para todos com aviso no-reply; recebimento direto apenas de domínios oficiais ou aprovados.">
                No-Reply · Somente domínios oficiais
              </div>
            )}
            <div className="profile-chip">
              <span className="profile-avatar" aria-hidden="true">
                {initialsFrom(userEmail)}
              </span>
              <span className="profile-email">{userEmail}</span>
            </div>
            <button
              type="button"
              className="sidebar-secondary"
              onClick={() => {
                setShowFolders(false);
                setTourStep(0);
              }}
            >
              <Compass size={16} /> Iniciar tour
            </button>
            <button type="button" data-tour="logout" onClick={handleLogout}>
              <LogOut size={16} /> Sair ({userEmail})
            </button>
          </div>
        </nav>

        <section className="messages" aria-label="Lista de mensagens">
          <header className="list-header">
            <button
              className="phone"
              type="button"
              aria-label="Abrir pastas"
              onClick={() => setShowFolders(true)}
            >
              <Menu />
            </button>
            <div className="list-title">
              <h1>{activeFolderLabel}</h1>
              <span className="count-pill">{activeCount}</span>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Atualizar"
              disabled={loadingList}
              onClick={() => void loadFolder(folder, showDrafts)}
            >
              <RefreshCw size={17} className={loadingList ? 'spin' : undefined} />
            </button>
            <button
              className="phone primary"
              type="button"
              aria-label="Nova mensagem"
              onClick={() => openComposer()}
            >
              <PenLine />
            </button>
          </header>

          <div className="search-wrap" data-tour="search">
            <label className="search">
              <Search size={16} />
              <input
                type="search"
                aria-label="Buscar mensagens"
                placeholder="Buscar por assunto ou remetente"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </label>
            {!showDrafts && (
              <div className="filter-pills" role="group" aria-label="Filtrar mensagens">
                <button
                  type="button"
                  className={!onlyUnread ? 'pill active' : 'pill'}
                  onClick={() => setOnlyUnread(false)}
                >
                  Todas
                </button>
                <button
                  type="button"
                  className={onlyUnread ? 'pill active' : 'pill'}
                  onClick={() => setOnlyUnread(true)}
                >
                  Não lidas
                </button>
              </div>
            )}
          </div>

          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}

          {loadingList ? (
            <MessageListSkeleton rows={6} />
          ) : showDrafts ? (
            filteredDrafts.length === 0 ? (
              <div className="empty-state">
                <FilePenLine size={32} />
                <p>Nenhum rascunho.</p>
              </div>
            ) : (
              <ul className="mail-list">
                {filteredDrafts.map((item) => (
                  <li key={item.id}>
                    <button
                      className="row"
                      type="button"
                      onClick={() => editDraft(item)}
                    >
                      <span className="avatar tone-amber" aria-hidden="true">
                        <FilePenLine size={16} />
                      </span>
                      <span className="preview">
                        <span className="line">
                          <strong>{item.draft.recipient || 'Sem destinatário'}</strong>
                          <span className="draft-tag">Rascunho</span>
                        </span>
                        <b>{item.draft.subject || '(Sem assunto)'}</b>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : filteredRows.length === 0 ? (
            <div className="empty-state">
              <MailOpen size={32} />
              <p>
                {searchQuery || onlyUnread
                  ? 'Nenhuma mensagem encontrada para este filtro.'
                  : 'Nenhuma mensagem nesta pasta.'}
              </p>
            </div>
          ) : (
            <ul className="mail-list">
              {filteredRows.map((row) => (
                <li key={row.id}>
                  <button
                    className={'row' + (row.read ? '' : ' unread')}
                    type="button"
                    aria-pressed={selected?.id === row.id}
                    onClick={() => void openMessage(row.id)}
                  >
                    <span className={`avatar ${avatarTone(row.sender)}`} aria-hidden="true">
                      {initialsFrom(row.sender)}
                    </span>
                    <span className="preview">
                      <span className="line">
                        <span>{row.sender}</span>
                        {!row.read && <span className="unread-dot" aria-label="Não lida" />}
                      </span>
                      <b>{row.subject}</b>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <main aria-label="Leitura" data-tour="reader">
          {loadingDetail ? (
            <>
              <header className="tools">
                <button
                  className="phone"
                  aria-label="Voltar"
                  type="button"
                  onClick={() => {
                    setSelected(null);
                    setLoadingDetail(false);
                  }}
                >
                  <ArrowLeft />
                </button>
              </header>
              <MessageDetailSkeleton />
            </>
          ) : selected ? (
            <>
              <header className="tools">
                <button
                  className="phone"
                  aria-label="Voltar"
                  type="button"
                  onClick={() => setSelected(null)}
                >
                  <ArrowLeft />
                </button>
                <button
                  type="button"
                  className="tool-btn"
                  disabled={!selected.replyToAddress}
                  onClick={() => openComposer(selected)}
                >
                  <Reply size={16} /> Responder
                </button>
                <button
                  type="button"
                  className="tool-btn"
                  onClick={() => void markUnread()}
                >
                  <Mail size={16} /> Não lida
                </button>
                <button
                  type="button"
                  className="tool-btn"
                  onClick={() => void moveSelected('archive')}
                >
                  <Archive size={16} /> Arquivar
                </button>
                <button
                  type="button"
                  className="tool-btn tool-danger"
                  onClick={() => void moveSelected('trash')}
                >
                  <Trash2 size={16} /> Lixeira
                </button>
              </header>
              <article className="reader-card">
                {selected.folder === 'requests' && selected.senderDomain && (
                  <div className="pending-domain-banner" role="region" aria-label="Domínio aguardando aceite">
                    <div>
                      <strong>Domínio não oficial: {selected.senderDomain}</strong>
                      <p>
                        Esta mensagem passou em DMARC, mas não pertence à lista oficial. Aceite para
                        mover todas as mensagens deste domínio para a Entrada ou bloqueie futuros
                        recebimentos.
                      </p>
                    </div>
                    <div className="domain-actions">
                      <button
                        type="button"
                        className="btn-domain-approve"
                        disabled={busyDomain === selected.senderDomain}
                        onClick={() => void handleDomainDecision(selected.senderDomain!, 'approve')}
                      >
                        <CheckCircle2 size={15} /> Aceitar domínio
                      </button>
                      <button
                        type="button"
                        className="btn-domain-block"
                        disabled={busyDomain === selected.senderDomain}
                        onClick={() => void handleDomainDecision(selected.senderDomain!, 'block')}
                      >
                        <Ban size={15} /> Bloquear
                      </button>
                    </div>
                  </div>
                )}
                <h2>{selected.subject}</h2>
                <div className="by">
                  <span className={`avatar ${avatarTone(selected.fromAddress)}`} aria-hidden="true">
                    {initialsFrom(selected.fromAddress)}
                  </span>
                  <div className="by-meta">
                    <p>De: {selected.fromAddress}</p>
                    {selected.receivedAtUtc && (
                      <time dateTime={selected.receivedAtUtc}>
                        {formatDate(selected.receivedAtUtc)}
                      </time>
                    )}
                  </div>
                </div>
                <pre className="mail-text">{selected.textBody}</pre>
              </article>
            </>
          ) : (
            <div className="empty-state empty-reader">
              <MailOpen size={44} />
              <h2>Selecione uma mensagem</h2>
              <p>Escolha um item na lista ao lado para visualizar o conteúdo completo.</p>
            </div>
          )}
        </main>

        <dialog ref={dialog} className="compose-dialog" aria-labelledby="compose-title">
          <header className="dialog-header">
            <h3 id="compose-title">
              <FilePenLine size={18} /> {draftRev > 0 ? 'Editar rascunho' : 'Compor'}
            </h3>
            <button
              type="button"
              className="icon-btn"
              aria-label="Fechar"
              onClick={() => dialog.current?.close()}
            >
              <X size={18} />
            </button>
          </header>
          <div className="compose-fields">
            {isNoReply && (
              <p className="noreply-note">
                Enviando como <strong>{mailboxLabel} (no-reply)</strong>: o envio é liberado para
                qualquer destinatário e inclui automaticamente aviso de não-resposta.
              </p>
            )}
            <label>
              Para
              <input
                value={to}
                onChange={(e) => setTo(e.target.value)}
                type="email"
                placeholder="destinatario@exemplo.com"
              />
            </label>
            <label>
              Assunto
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Assunto da mensagem"
              />
            </label>
            <label>
              Mensagem
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={8}
                placeholder="Escreva sua mensagem..."
              />
            </label>
          </div>
          <div className="compose-actions">
            <button type="button" className="btn-outline" onClick={() => void handleSaveDraft()}>
              Salvar rascunho
            </button>
            <button
              type="button"
              className="btn-cta"
              disabled={sending}
              onClick={() => void handleSend()}
            >
              <Send size={15} /> {sending ? 'Enviando…' : 'Enviar'}
            </button>
            <button type="button" className="btn-link" onClick={() => dialog.current?.close()}>
              Fechar
            </button>
          </div>
        </dialog>
      </div>

      {showWelcome && (
        <WelcomeConsentModal
          mailbox={mailboxLabel}
          email={userEmail}
          onSkip={() => {
            persistOnboardingDone();
            setShowWelcome(false);
          }}
          onStartTour={() => {
            persistOnboardingDone();
            setShowWelcome(false);
            setTourStep(0);
          }}
        />
      )}

      {!showWelcome && tourStep !== null && (
        <GuidedTourCard
          stepIndex={tourStep}
          onPrev={() => setTourStep((s) => (s !== null && s > 0 ? s - 1 : 0))}
          onNext={() =>
            setTourStep((s) =>
              s !== null && s < MAIL_TOUR_STEPS.length - 1 ? s + 1 : null,
            )
          }
          onFinish={() => setTourStep(null)}
        />
      )}

      {showDomains && (
        <DomainPoliciesModal
          overview={domainOverview}
          loading={loadingDomains}
          busyDomain={busyDomain}
          onClose={() => setShowDomains(false)}
          onDecide={(domain, decision) => void handleDomainDecision(domain, decision)}
        />
      )}
    </>
  );
}
