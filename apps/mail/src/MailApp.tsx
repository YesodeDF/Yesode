import { useEffect, useRef, useState } from 'react';
import { Archive, ArrowLeft, Menu, X, FilePenLine, Inbox, LogOut, Mail, PenLine, Reply, Send, Trash2 } from 'lucide-react';
import { ensureAddress, type Folder } from './mailbox';
import {
  deleteDraft,
  getSession,
  listDrafts,
  readDraft,
  listMessages,
  logout,
  readMessage,
  saveDraft,
  sendMail,
  updateMessageView,
  type MailRow,
  type MailSession,
  type StoredMailDetail,
  type SavedDraft,
} from './api';

const FOLDERS: Array<{ key: Folder; label: string; Icon: typeof Inbox }> = [
  { key: 'inbox', label: 'Entrada', Icon: Inbox },
  { key: 'sent', label: 'Enviados', Icon: Send },
  { key: 'archive', label: 'Arquivo', Icon: Archive },
  { key: 'trash', label: 'Lixeira', Icon: Trash2 },
];

export function MailApp() {
  const [session, setSession] = useState<MailSession | null>(null);
  const [folder, setFolder] = useState<Folder>('inbox');
  const [showDrafts, setShowDrafts] = useState(false);
  const [showFolders, setShowFolders] = useState(false);
  const [drafts, setDrafts] = useState<SavedDraft[]>([]);
  const [sending, setSending] = useState(false);
  const sendInFlight = useRef(false);
  const lastSend = useRef<{payload:string;key:string} | null>(null);
  const [rows, setRows] = useState<MailRow[]>([]);
  const [selected, setSelected] = useState<StoredMailDetail | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [draftId, setDraftId] = useState<string>(() => crypto.randomUUID());
  const [draftRev, setDraftRev] = useState(0);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<string | undefined>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    void getSession().then(setSession).catch(() => setSession({authenticated:false}));
  }, []);

  useEffect(() => {
    if (!session?.authenticated) return;
    let active = true;
    const fail = () => { if (active) setError('Não foi possível carregar as mensagens.'); };
    if (showDrafts) {
      void listDrafts().then(ids => Promise.all(ids.map(readDraft)))
        .then(items => { if (active) setDrafts(items); }).catch(fail);
    } else {
      void listMessages(folder).then(data => { if (active) setRows(data); }).catch(fail);
    }
    return () => { active = false; };
  }, [session, folder, showDrafts]);

  if (!session) {
    return (
      <main className="closed">
        <b>Yesode Mail</b>
        <p>Verificando sessão...</p>
      </main>
    );
  }

  if (!session.authenticated || !session.csrfToken) {
    return (
      <main className="closed">
        <b>Yesode Mail</b>
        <h1>social@yesode.com</h1>
        <p>Acesso restrito às identidades autorizadas.</p>
        <a href="/api/auth/login">
          Entrar com Yesode Identity
        </a>
      </main>
    );
  }

  const csrf = session.csrfToken;

  async function openMessage(id: string) {
    try {
      const detail = await readMessage(id);
      setSelected(detail);
      setNotice('');
      if (rows.some(row => row.id === id && !row.read)) {
        await updateMessageView(id, folder, true, csrf);
        setRows(items => items.map(row => row.id === id ? {...row, read:true} : row));
      }
      setError('');
    } catch {
      setError('Falha ao abrir a mensagem.');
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
    if (lastSend.current?.payload !== payload) lastSend.current = {payload, key:crypto.randomUUID()};
    try {
      await sendMail(lastSend.current.key, normalized, title, body, csrf, replyTo);
      dialog.current?.close();
      setNotice('Mensagem enfileirada para envio.');
      if (draftRev > 0) {
        try {
          await deleteDraft(draftId, draftRev, csrf);
          setDrafts(items => items.filter(item => item.id !== draftId));
        } catch {
          setNotice('Mensagem enfileirada. O rascunho continua disponível.');
        }
      }
      if (!showDrafts) setRows(await listMessages(folder));
    } catch (err) {
      setError(err instanceof Error && err.message === 'recipient_suppressed'
        ? 'Este destinatário está bloqueado para envio.' : 'Falha ao enviar mensagem.');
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
      setRows(await listMessages(folder));
    } catch {
      setError('Falha ao atualizar pasta da mensagem.');
    }
  }

  async function handleLogout() {
    await logout(csrf);
    setSession({ authenticated: false });
  }

  return (
    <div className={'shell' + (showFolders ? ' navigating' : '') + (selected ? ' reading' : '')}>
      <nav aria-label="Pastas">
        <div className="brand">
          <Mail /> <strong>Yesode</strong> Mail
          <button className="phone" type="button" aria-label="Fechar pastas" onClick={() => setShowFolders(false)}><X /></button>
        </div>
        <button type="button" onClick={() => openComposer()}>
          <PenLine size={16} /> Nova mensagem
        </button>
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
            }}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
        <button type="button" aria-current={showDrafts ? 'page' : undefined} onClick={() => {
          setSelected(null); setError(''); setShowFolders(false); setShowDrafts(true);
        }}><FilePenLine /> Rascunhos</button>
        <button type="button" onClick={handleLogout}>
          <LogOut size={16} /> Sair ({session.email || session.name})
        </button>
      </nav>

      <section className="messages" aria-label="Lista de mensagens">
        <header>
          <button className="phone" type="button" aria-label="Abrir pastas" onClick={() => setShowFolders(true)}><Menu /></button>
          <h1>{showDrafts ? 'Rascunhos' : FOLDERS.find(pane => pane.key === folder)?.label}</h1>
          <button className="phone primary" type="button" aria-label="Nova mensagem" onClick={() => openComposer()}><PenLine /></button>
        </header>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {showDrafts ? (
          drafts.length === 0 ? <p>Nenhum rascunho.</p> : <ul className="mail-list">
            {drafts.map(item => <li key={item.id}><button className="row" type="button" onClick={() => editDraft(item)}>
              {item.draft.subject || '(Sem assunto)'}
            </button></li>)}
          </ul>
        ) : rows.length === 0 ? (
          <p>Nenhuma mensagem nesta pasta.</p>
        ) : (
          <ul className="mail-list">
            {rows.map((row) => (
              <li key={row.id}>
                <button className={'row' + (row.read ? '' : ' unread')} type="button"
                  aria-pressed={selected?.id === row.id} onClick={() => void openMessage(row.id)}>
                  <span className="preview"><span>{row.sender}</span><b>{row.subject}</b></span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <main aria-label="Leitura">
        {selected ? (
          <>
            <header className="tools">
              <button className="phone" aria-label="Voltar" type="button" onClick={() => setSelected(null)}><ArrowLeft /></button>
              <button type="button" disabled={!selected.replyToAddress} onClick={() => openComposer(selected)}>
                <Reply size={16} /> Responder
              </button>
              <button type="button" onClick={() => void moveSelected('archive')}>
                <Archive size={16} /> Arquivar
              </button>
              <button type="button" onClick={() => void moveSelected('trash')}>
                <Trash2 size={16} /> Lixeira
              </button>
            </header>
            <article>
              <h2>{selected.subject}</h2>
              <p>De: {selected.fromAddress}</p>
              <pre className="mail-text">{selected.textBody}</pre>
            </article>
          </>
        ) : (
          <p>Selecione uma mensagem.</p>
        )}
      </main>

      <dialog ref={dialog}>
        <h3>
          <FilePenLine size={16} /> Compor
        </h3>
        <label>
          Para
          <input value={to} onChange={(e) => setTo(e.target.value)} type="email" />
        </label>
        <label>
          Assunto
          <input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </label>
        <label>
          Mensagem
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8} />
        </label>
        <div>
          <button type="button" onClick={() => void handleSaveDraft()}>
            Salvar rascunho
          </button>
          <button type="button" disabled={sending} onClick={() => void handleSend()}>
            Enviar
          </button>
          <button type="button" onClick={() => dialog.current?.close()}>
            Fechar
          </button>
        </div>
      </dialog>
    </div>
  );
}
