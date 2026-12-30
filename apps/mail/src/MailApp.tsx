import { useEffect, useRef, useState } from 'react';
import { Archive, FilePenLine, Inbox, LogOut, Mail, PenLine, Reply, Send, Trash2 } from 'lucide-react';
import { ensureAddress, type Folder } from './mailbox';
import {
  getSession,
  listMessages,
  logout,
  readMessage,
  saveDraft,
  sendMail,
  updateMessageView,
  type MailRow,
  type MailSession,
  type StoredMailDetail,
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
    void getSession().then((s) => setSession(s));
  }, []);

  useEffect(() => {
    if (!session?.authenticated) return;
    setError('');
    void listMessages(folder)
      .then((data) => setRows(data))
      .catch(() => setError('Não foi possível carregar as mensagens.'));
  }, [session, folder]);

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
        <a href="/api/auth/login" style={{ marginTop: '1rem', fontWeight: 600 }}>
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
      setError('');
    } catch {
      setError('Falha ao abrir a mensagem.');
    }
  }

  function openComposer(reply?: StoredMailDetail) {
    setDraftId(crypto.randomUUID());
    setDraftRev(0);
    setTo(reply?.fromAddress ?? '');
    setSubject(reply ? `Re: ${reply.subject.replace(/^Re:\s*/i, '')}` : '');
    setBody('');
    setReplyTo(reply?.id);
    dialog.current?.showModal();
  }

  async function handleSaveDraft() {
    try {
      const res = await saveDraft(draftId, draftRev, to, subject, body, csrf, replyTo);
      setDraftRev(res.revision);
      setNotice('Rascunho salvo.');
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
    try {
      await sendMail(crypto.randomUUID(), normalized, subject.trim() || '(Sem assunto)', body, csrf, replyTo);
      dialog.current?.close();
      setNotice('Mensagem enfileirada para envio.');
      const next = await listMessages(folder);
      setRows(next);
    } catch {
      setError('Falha ao enviar mensagem.');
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
    <div className="shell">
      <nav aria-label="Pastas">
        <div className="brand">
          <Mail /> <strong>Yesode</strong> Mail
        </div>
        <button type="button" onClick={() => openComposer()}>
          <PenLine size={16} /> Nova mensagem
        </button>
        {FOLDERS.map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            aria-current={folder === key ? 'page' : undefined}
            onClick={() => {
              setFolder(key);
              setSelected(null);
            }}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
        <button type="button" onClick={handleLogout}>
          <LogOut size={16} /> Sair ({session.email || session.name})
        </button>
      </nav>

      <section aria-label="Lista de mensagens">
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {rows.length === 0 ? (
          <p>Nenhuma mensagem nesta pasta.</p>
        ) : (
          <ul>
            {rows.map((row) => (
              <li key={row.id}>
                <button type="button" onClick={() => void openMessage(row.id)}>
                  <strong>{row.read ? row.subject : `● ${row.subject}`}</strong>
                  <span>{row.sender}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <article aria-label="Leitura">
        {selected ? (
          <>
            <h2>{selected.subject}</h2>
            <p>De: {selected.fromAddress}</p>
            <div>
              <button type="button" onClick={() => openComposer(selected)}>
                <Reply size={16} /> Responder
              </button>
              <button type="button" onClick={() => void moveSelected('archive')}>
                <Archive size={16} /> Arquivar
              </button>
              <button type="button" onClick={() => void moveSelected('trash')}>
                <Trash2 size={16} /> Lixeira
              </button>
            </div>
            <pre style={{ whiteSpace: 'pre-wrap' }}>{selected.textBody}</pre>
          </>
        ) : (
          <p>Selecione uma mensagem.</p>
        )}
      </article>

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
          <button type="button" onClick={() => void handleSend()}>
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
