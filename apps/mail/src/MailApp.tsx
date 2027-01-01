import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { Folder } from './mailbox';
import {
  decideDomainPolicy, deleteDraft, listDomainPolicies, logout, mailErrorMessage, MailRequestError,
  readMessage, updateMessageView, type DomainPoliciesOverview, type MailSession,
  type StoredMailDetail, type SavedDraft,
} from './api';
import { MessageDetailSkeleton, MessageListSkeleton, OverlaySkeleton } from './components/MailSkeletons';
import type { ComposeSeed } from './components/ComposeMail';
import { useMailboxPages } from './useMailboxPages';
import { ThemeSelect } from './theme';

const Composer = lazy(() => import('./components/ComposeMail').then(module => ({ default: module.ComposeMail })));
const DomainPolicies = lazy(() => import('./components/DomainPoliciesModal').then(module => ({ default: module.DomainPoliciesModal })));
const Welcome = lazy(() => import('./components/WelcomeTour').then(module => ({ default: module.WelcomeConsentModal })));
const Tour = lazy(() => import('./components/WelcomeTour').then(module => ({ default: module.GuidedTourCard })));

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

interface Props {
  session: MailSession;
  csrf: string;
  onExpired: () => void;
  onLogout: () => void;
}

export function MailApp({ session, csrf, onExpired, onLogout }: Props) {
  const [folder, setFolder] = useState<Folder>('inbox');
  const [showDrafts, setShowDrafts] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [readerId, setReaderId] = useState<string | null>(null);
  const [selected, setSelected] = useState<StoredMailDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [readerError, setReaderError] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchField = useRef<HTMLInputElement>(null);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [compose, setCompose] = useState<ComposeSeed | null>(null);
  const [retainedDraft, setRetainedDraft] = useState<Pick<ComposeSeed, 'id' | 'revision'> | null>(null);
  const [showWelcome, setShowWelcome] = useState(() => {
    try { return !!session.email && !localStorage.getItem(consentStorageKey(session.email)); }
    catch { return false; }
  });
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [domainOverview, setDomainOverview] = useState<DomainPoliciesOverview | null>(null);
  const [showDomains, setShowDomains] = useState(false);
  const [loadingDomains, setLoadingDomains] = useState(false);
  const [domainError, setDomainError] = useState('');
  const [busyDomain, setBusyDomain] = useState<string | null>(null);
  const domainRequest = useRef<AbortController | null>(null);
  const domainBusy = useRef(false);
  const [showSentAction, setShowSentAction] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const presentError = useCallback((cause: unknown, fallback: string) => {
    if (cause instanceof MailRequestError && cause.status === 401) onExpired();
    return mailErrorMessage(cause, fallback);
  }, [onExpired]);

  const listError = useCallback((cause: unknown) => setError(
    presentError(cause, 'Não foi possível carregar as mensagens.')), [presentError]);
  const {
    rows, drafts, draftTotal, loading: loadingList, hasMore, load,
    markRead, invalidateDrafts, invalidateFolder,
  } = useMailboxPages(folder, showDrafts, listError);

  const loadDomainPolicies = useCallback(async () => {
    domainRequest.current?.abort();
    const controller = new AbortController();
    domainRequest.current = controller;
    setLoadingDomains(true);
    setDomainError('');
    try {
      const overview = await listDomainPolicies(controller.signal);
      if (!controller.signal.aborted) setDomainOverview(overview);
    } catch (cause) {
      if (!controller.signal.aborted) setDomainError(
        presentError(cause, 'Não foi possível carregar os domínios.'));
    } finally {
      if (!controller.signal.aborted) setLoadingDomains(false);
    }
  }, [presentError]);

  useEffect(() => {
    if (!showDomains && !compose && folder !== 'requests') return;
    void loadDomainPolicies();
    return () => domainRequest.current?.abort();
  }, [compose, folder, showDomains, loadDomainPolicies]);

  const clearReader = useCallback(() => {
    request.current?.abort();
    setReaderId(null);
    setSelected(null);
    setLoadingDetail(false);
    setReaderError('');
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    function onBack() { clearReader(); }
    window.addEventListener('popstate', onBack);
    return () => {
      window.removeEventListener('popstate', onBack);
      request.current?.abort();
      domainRequest.current?.abort();
    };
  }, [clearReader]);

  function backToList() {
    clearReader();
    if (history.state?.mailReader) history.back();
  }

  function chooseFolder(next: Folder, isDrafts = false) {
    drawer.current?.close();
    backToList();
    setShowDrafts(isDrafts);
    setFolder(next);
    setSearchQuery('');
    setOnlyUnread(false);
    setError('');
  }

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

  const userEmail = session.email || session.name || 'Membro';
  const mailboxLabel = session.mailbox || 'social@yesode.com';

  function persistOnboardingDone() {
    try {
      window.localStorage.setItem(consentStorageKey(userEmail), new Date().toISOString());
    } catch {
      // A restricted browser may discard preferences.
    }
  }

  async function openMessage(id: string, button?: HTMLButtonElement) {
    if (button) opener.current = button;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (window.matchMedia('(max-width: 767px), (max-width: 1023px) and (orientation: portrait)').matches &&
        !history.state?.mailReader) history.pushState({ mailReader: true }, '');
    setReaderId(id);
    setLoadingDetail(true);
    setSelected(null);
    setReaderError('');
    try {
      const detail = await readMessage(id, controller.signal);
      if (controller.signal.aborted) return;
      setSelected(detail);
      if (rows.some(row => row.id === id && !row.read)) {
        await updateMessageView(id, folder, true, csrf);
        if (!controller.signal.aborted) markRead(id, true);
      }
    } catch (cause) {
      if (!controller.signal.aborted) setReaderError(presentError(cause, 'Não foi possível abrir a mensagem.'));
    } finally {
      if (!controller.signal.aborted) setLoadingDetail(false);
    }
  }

  function openComposer(reply?: StoredMailDetail) {
    drawer.current?.close();
    setCompose({
      id: crypto.randomUUID(), revision: 0, to: reply?.replyToAddress ?? '',
      subject: reply ? `Re: ${reply.subject.replace(/^Re:\s*/i, '')}` : '', body: '', replyTo: reply?.id,
    });
  }

  function editDraft(item: SavedDraft) {
    setCompose({
      id: item.id, revision: item.revision, to: item.draft.recipient, subject: item.draft.subject,
      body: item.draft.body, replyTo: item.draft.reply_to ?? undefined,
    });
  }

  function closeComposer() {
    setCompose(null);
    if (showDrafts) void load();
  }

  function confirmSent(retained?: Pick<ComposeSeed, 'id' | 'revision'>) {
    invalidateFolder('sent');
    setRetainedDraft(retained ?? null);
    closeComposer();
    setNotice(retained ? 'Mensagem enviada. Não foi possível remover o rascunho.' : 'Mensagem enviada.');
    setShowSentAction(true);
    if (folder === 'sent' && !showDrafts) void load();
  }

  async function removeRetainedDraft() {
    if (!retainedDraft) return;
    try {
      await deleteDraft(retainedDraft.id, retainedDraft.revision, csrf);
      invalidateDrafts();
      setRetainedDraft(null);
      setNotice('Rascunho removido.');
      if (showDrafts) void load();
    } catch (cause) {
      setError(presentError(cause, 'Não foi possível remover o rascunho.'));
    }
  }

  async function moveSelected(target: Folder) {
    if (!selected) return;
    try {
      await updateMessageView(selected.id, target, true, csrf);
      invalidateFolder(target);
      backToList();
      setNotice(`Mensagem movida para ${FOLDERS.find(item => item.key === target)?.label ?? target}.`);
      await load();
    } catch (cause) {
      setReaderError(presentError(cause, 'Não foi possível mover a mensagem.'));
    }
  }

  async function markUnread() {
    if (!selected) return;
    try {
      await updateMessageView(selected.id, folder, false, csrf);
      markRead(selected.id, false);
      backToList();
      setNotice('Mensagem marcada como não lida.');
    } catch (cause) {
      setReaderError(presentError(cause, 'Não foi possível atualizar a mensagem.'));
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout(csrf);
      onLogout();
    } catch (cause) {
      setError(presentError(cause, 'Não foi possível confirmar a saída. Tente novamente.'));
    } finally {
      setLoggingOut(false);
    }
  }

  async function handleDomainDecision(domain: string, decision: 'approve' | 'block') {
    if (domainBusy.current) return;
    domainBusy.current = true;
    setBusyDomain(domain);
    setDomainError('');
    setReaderError('');
    try {
      const result = await decideDomainPolicy(domain, decision, csrf);
      setNotice(decision === 'approve'
        ? `Mensagens de ${result.domain} foram permitidas.`
        : `Mensagens de ${result.domain} foram bloqueadas.`);
      if (selected?.senderDomain === result.domain && folder === 'requests') backToList();
      invalidateFolder('inbox');
      invalidateFolder('requests');
      invalidateFolder('trash');
      await Promise.all([loadDomainPolicies(), load()]);
    } catch (cause) {
      const message = presentError(cause, 'Não foi possível atualizar o domínio.');
      setDomainError(message);
      if (!showDomains) setReaderError(message);
    } finally {
      domainBusy.current = false;
      setBusyDomain(null);
    }
  }

  function confirmDomain(domain: string, decision: 'approve' | 'block') {
    const question = decision === 'approve'
      ? `Permitir ${domain}? As mensagens aguardando aprovação serão movidas para a Entrada. Novas mensagens autorizadas deste domínio também entrarão na caixa.`
      : `Bloquear ${domain}? As mensagens em Solicitações irão para a Lixeira e novos recebimentos serão bloqueados.`;
    if (window.confirm(question)) void handleDomainDecision(domain, decision);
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

  const folderMenu = (mobile: boolean) => (
        <nav aria-label="Pastas" >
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
            {mobile && <button type="button" aria-label="Fechar pastas" className="drawer-close" onClick={() => drawer.current?.close()}><X /></button>}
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
                onClick={() => chooseFolder(key)}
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
              onClick={() => chooseFolder(folder, true)}
            >
              <FilePenLine size={16} /> Rascunhos
              {showDrafts && drafts.length > 0 && (
                <small className="nav-badge">{drafts.length}</small>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                drawer.current?.close();
                setShowDomains(true);
              }}
            >
              <ShieldCheck size={16} /> Domínios permitidos
            </button>
          </div>

          <div className="sidebar-footer">
            <ThemeSelect />
            {error && mobile && <p role="alert">{error}</p>}
            {isNoReply && (
              <div className="noreply-pill">
                Este endereço não recebe respostas.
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
                drawer.current?.close();
                setTourStep(0);
              }}
            >
              <Compass size={16} /> Iniciar tour
            </button>
            <button type="button" data-tour="logout" disabled={loggingOut} onClick={() => void handleLogout()}>
              <LogOut size={16} /> Sair ({userEmail})
            </button>
          </div>
        </nav>
  );

  return (
    <>
      <div
        className={
          'shell' +
          (readerId ? ' reading' : '')
        }
      >
        <aside className="desktop-folders" data-tour="folders">{folderMenu(false)}</aside>
        <dialog ref={drawer} className="mobile-folders" aria-label="Menu de pastas">{folderMenu(true)}</dialog>

        <section className="messages" aria-label="Lista de mensagens">
          <header className="list-header">
            <button
              className="phone"
              type="button"
              aria-label="Abrir pastas"
              data-tour="folders" onClick={() => drawer.current?.showModal()}
            >
              <Menu />
            </button>
            <div className="list-title">
              <h1>{activeFolderLabel}</h1>

            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Atualizar"
              disabled={loadingList}
              onClick={() => { setError(''); void load(); }}
            >
              <RefreshCw size={17} className={loadingList ? 'spin' : undefined} />
            </button>
            <button type="button" className="phone icon-btn" aria-label="Buscar" aria-expanded={searchOpen}
              onClick={() => {
                setSearchOpen(!searchOpen);
                if (!searchOpen) requestAnimationFrame(() => searchField.current?.focus());
              }}><Search size={20} /></button>
          </header>

          <div className={'search-wrap' + (searchOpen ? ' search-open' : '')} data-tour="search">
            <label className="search">
              <Search size={16} />
              <input
                type="search" ref={searchField}
                aria-label="Buscar nas mensagens carregadas"
                placeholder="Buscar nas mensagens carregadas"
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

          {error && <div className="list-feedback" role="alert">{error}
            <button type="button" onClick={() => { setError(''); void load(); }}>Tentar novamente</button>
          </div>}
          <div className="inbox-scroll" aria-busy={loadingList}>

          {loadingList && activeCount === 0 && !rows.length && !drafts.length ? (
            <MessageListSkeleton rows={6} label={showDrafts ? 'Carregando rascunhos' : undefined} />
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
                  ? 'Nenhuma mensagem carregada corresponde ao filtro.'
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
                    onClick={event => void openMessage(row.id, event.currentTarget)}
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
          {hasMore && <div className="page-controls">
            {loadingList ? <MessageListSkeleton rows={2} label="Carregando mais itens" /> :
              <button type="button" className="btn-outline" onClick={() => { setError(''); void load('more'); }}>
                Carregar mais
              </button>}
          </div>}
          {showDrafts && draftTotal > 0 && <p className="loaded-label">{drafts.length} rascunhos carregados</p>}
          </div>
          <button className="mobile-compose btn-cta" type="button" data-tour="compose" onClick={() => openComposer()}>
            <PenLine size={19} /> Nova mensagem
          </button>
        </section>

        <main className="reader-pane" aria-label="Leitura" data-tour="reader">
          {loadingDetail ? (
            <>
              <header className="tools">
                <button
                  className="phone"
                  aria-label="Voltar"
                  type="button"
                  onClick={backToList}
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
                  onClick={backToList}
                >
                  <ArrowLeft />
                </button>
                <button
                  type="button"
                  className="tool-btn tool-primary"
                  disabled={!selected.replyToAddress}
                  onClick={() => openComposer(selected)}
                >
                  <Reply size={16} /> <span>Responder</span>
                </button>
                <button
                  type="button"
                  className="tool-btn" aria-label="Marcar como não lida"
                  onClick={() => void markUnread()}
                >
                  <Mail size={16} /> <span>Não lida</span>
                </button>
                <button
                  type="button"
                  className="tool-btn" aria-label="Arquivar"
                  onClick={() => void moveSelected('archive')}
                >
                  <Archive size={16} /> <span>Arquivar</span>
                </button>
                <button
                  type="button"
                  className="tool-btn tool-danger" aria-label="Mover para lixeira"
                  onClick={() => void moveSelected('trash')}
                >
                  <Trash2 size={16} /> <span>Mover para lixeira</span>
                </button>
              </header>
              <article className="reader-card">
                {selected.folder === 'requests' && selected.senderDomain && (
                  <div className="pending-domain-banner" role="region" aria-label="Domínio aguardando aceite">
                    <div>
                      <strong>Remetente ainda não aprovado</strong>
                      <p>
                        Permita mensagens de {selected.senderDomain} para movê-las para a Entrada.
                        Bloquear impede novos recebimentos deste domínio.
                      </p>
                    </div>
                    <div className="domain-actions">
                      <button
                        type="button"
                        className="btn-domain-approve"
                        disabled={busyDomain === selected.senderDomain}
                        onClick={() => confirmDomain(selected.senderDomain!, 'approve')}
                      >
                        <CheckCircle2 size={15} /> Permitir domínio
                      </button>
                      <button
                        type="button"
                        className="btn-domain-block"
                        disabled={busyDomain === selected.senderDomain}
                        onClick={() => confirmDomain(selected.senderDomain!, 'block')}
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
                {readerError && <p role="alert" className="list-feedback">{readerError}</p>}
                <pre className="mail-text">{selected.textBody}</pre>
              </article>
            </>
          ) : readerId && readerError ? (
            <div className="reader-failure">
              <button type="button" onClick={backToList}><ArrowLeft size={18} /> Voltar</button>
              <p role="alert">{readerError}</p>
              <button type="button" onClick={() => void openMessage(readerId)}>Tentar novamente</button>
            </div>
          ) : (
            <div className="empty-state empty-reader">
              <MailOpen size={44} />
              <h2>Selecione uma mensagem</h2>
              <p>Escolha um item na lista ao lado para visualizar o conteúdo completo.</p>
            </div>
          )}
        </main>

      </div>

      {notice && <aside className="mail-notice" aria-label="Aviso">
        <p role="status">{notice}</p>
        {showSentAction && <button type="button" onClick={() => {
          chooseFolder('sent'); setShowSentAction(false); setNotice('');
        }}>Ver em Enviados</button>}
        {retainedDraft && <button type="button" onClick={() => void removeRetainedDraft()}>Remover rascunho</button>}
        <button type="button" aria-label="Fechar aviso" onClick={() => { setNotice(''); setShowSentAction(false); }}><X size={17} /></button>
      </aside>}
      {compose && (
        <Suspense fallback={<OverlaySkeleton label="Abrindo editor" onClose={closeComposer} />}>
          <Composer seed={compose} csrf={csrf} mailbox={mailboxLabel} noReply={isNoReply}
            onClose={closeComposer} onSent={confirmSent} onDraftChanged={invalidateDrafts} onExpired={onExpired} />
        </Suspense>
      )}
      {showWelcome && (
        <Suspense fallback={null}><Welcome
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
        /></Suspense>
      )}

      {!showWelcome && tourStep !== null && (
        <Suspense fallback={null}><Tour
          stepIndex={tourStep}
          onPrev={() => setTourStep((s) => (s !== null && s > 0 ? s - 1 : 0))}
          onNext={() =>
            setTourStep((s) =>
              s === null ? null : s + 1,
            )
          }
          onFinish={() => setTourStep(null)}
        /></Suspense>
      )}

      {showDomains && (
        <Suspense fallback={<OverlaySkeleton label="Carregando domínios" onClose={() => setShowDomains(false)} />}><DomainPolicies
          overview={domainOverview}
          loading={loadingDomains}
          busyDomain={busyDomain}
          error={domainError}
          onRetry={() => void loadDomainPolicies()}
          onClose={() => setShowDomains(false)}
          onDecide={confirmDomain}
        /></Suspense>
      )}
    </>
  );
}
