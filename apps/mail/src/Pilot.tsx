import { useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  BookUser,
  FilePenLine,
  Inbox,
  Mail,
  MailOpen,
  Menu,
  PenLine,
  Reply,
  Search,
  Send,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { ensureAddress, fileMessage, type Folder, type Message } from './mailbox';
import { samples } from './sample';

const folders = [
  ['inbox', 'Entrada', Inbox],
  ['sent', 'Enviados', Send],
  ['drafts', 'Rascunhos', FilePenLine],
  ['archive', 'Arquivo', Archive],
  ['trash', 'Lixeira', Trash2],
] as const;
const initials = (name: string) =>
  name
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('');
const mailbox = 'social@example.invalid';
const now = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function Pilot() {
  const [items, setItems] = useState(samples);
  const [folder, setFolder] = useState<Folder>('inbox');
  const [current, setCurrent] = useState<string | null>(samples[0].id);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState(samples.map((m) => m.address));
  const [draft, setDraft] = useState<Message | null>(null);
  const [notice, setNotice] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const last = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const list = items.filter(
    (m) =>
      m.folder === folder &&
      [m.address, m.name, m.subject, m.body].some((s) =>
        s.toLowerCase().includes(search.trim().toLowerCase()),
      ),
  );
  const item = list.find((m) => m.id === current);
  const heading = folders.find(([key]) => key === folder)?.[1];

  function changeFolder(next: Folder) {
    setFolder(next);
    setCurrent(null);
    setSearch('');
    setMenu(false);
    setOpen(false);
    setNotice('');
  }
  function edit(message?: Message) {
    setDraft(
      message?.folder === 'drafts'
        ? message
        : {
            id: crypto.randomUUID(),
            address: message?.address ?? '',
            name: '',
            unread: false,
            subject: message ? 'Re: ' + message.subject.replace(/^Re: /i, '') : '',
            body: '',
            folder: 'drafts',
            replyTo: message?.id,
            time: now(),
            outgoing: true,
          },
    );
    setMenu(false);
    requestAnimationFrame(() => dialog.current?.showModal());
  }
  function closeReader() {
    setOpen(false);
    requestAnimationFrame(() => last.current?.focus());
  }
  function move(message: Message, next: Folder) {
    setItems((rows) => fileMessage(rows, { ...message, folder: next }));
    setCurrent(null);
    closeReader();
    setNotice('Mensagem movida para ' + folders.find(([key]) => key === next)?.[1]);
  }
  function save(send: boolean) {
    if (!draft) return;
    const address = ensureAddress(draft.address);
    if (send && (!address || !draft.body.trim())) return;
    const updated: Message = {
      ...draft,
      time: now(),
      name: address || draft.address || 'Sem destinatário',
      address: address ?? draft.address,
      folder: send ? 'sent' : 'drafts',
    };
    setItems((rows) => fileMessage(rows, updated));
    dialog.current?.close();
    changeFolder(updated.folder);
    setNotice(send ? 'Envio simulado. Nenhum e-mail saiu do navegador.' : 'Rascunho salvo nesta sessão.');
  }

  return (
    <div className={'shell' + (open && item ? ' reading' : '') + (menu ? ' navigating' : '')}>
      <nav aria-label="Pastas">
        <div className="brand">
          <Mail /> <strong>Yesode</strong> Mail
          <button className="phone" aria-label="Fechar pastas" onClick={() => setMenu(false)}>
            <X />
          </button>
        </div>
        <button className="primary compose" onClick={() => edit()}>
          <PenLine /> Escrever
        </button>
        {folders.map(([key, label, Icon]) => {
          const count = items.filter((row) => row.folder === key && (key === 'drafts' || row.unread)).length;
          return (
            <button
              key={key}
              aria-current={folder === key ? 'page' : undefined}
              onClick={() => changeFolder(key)}
            >
              <Icon />
              {label}
              {count > 0 && <small>{count}</small>}
            </button>
          );
        })}
        <hr />
        <button
          onClick={() => {
            setDraft(null);
            setMenu(false);
            requestAnimationFrame(() => dialog.current?.showModal());
          }}
        >
          <BookUser />
          Contatos
        </button>
        <footer>
          <strong>Social</strong>
          <span>{mailbox}</span>
          <small>Simulação local</small>
        </footer>
      </nav>
      <section className="messages" aria-label="Mensagens">
        <header>
          <button className="phone" aria-label="Abrir pastas" onClick={() => setMenu(true)}>
            <Menu />
          </button>
          <h1>{heading}</h1>
          <span>{list.length}</span>
          <button className="phone primary" aria-label="Nova mensagem" onClick={() => edit()}>
            <PenLine />
          </button>
        </header>
        <label className="search">
          <Search />
          <input
            aria-label="Buscar mensagens"
            type="search"
            placeholder="Buscar mensagens"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <div role="status">{notice}</div>
        <div className="rows">
          {list.map((row) => (
            <button
              className={'row' + (row.unread ? ' unread' : '')}
              aria-pressed={current === row.id}
              key={row.id}
              onClick={(e) => {
                last.current = e.currentTarget;
                if (folder === 'drafts') return edit(row);
                setItems((all) => all.map((m) => (m.id === row.id ? { ...m, unread: false } : m)));
                setCurrent(row.id);
                setOpen(true);
                setNotice('');
                requestAnimationFrame(() => back.current?.focus());
              }}
            >
              <span className="avatar">{initials(row.name)}</span>
              <span className="preview">
                <span className="line">
                  <strong>{row.name}</strong>
                  <time>{row.time}</time>
                </span>
                <b>{row.subject || '(Sem assunto)'}</b>
                <span>{row.body || 'Sem conteúdo'}</span>
              </span>
            </button>
          ))}
          {!list.length && (
            <p className="empty">{search ? 'Nenhuma mensagem encontrada.' : 'Esta pasta está vazia.'}</p>
          )}
        </div>
      </section>
      <main>
        {item ? (
          <>
            <header className="tools">
              <button className="phone" ref={back} aria-label="Voltar" onClick={closeReader}>
                <ArrowLeft />
              </button>
              {folder === 'archive' || folder === 'trash' ? (
                <button onClick={() => move(item, item.outgoing ? 'sent' : 'inbox')}>
                  <Undo2 />
                  Restaurar
                </button>
              ) : (
                <button onClick={() => move(item, 'archive')}>
                  <Archive />
                  Arquivar
                </button>
              )}
              <button
                title={item.unread ? 'Marcar como lida' : 'Marcar como não lida'}
                aria-label={item.unread ? 'Marcar como lida' : 'Marcar como não lida'}
                onClick={() =>
                  setItems((rows) =>
                    rows.map((row) => (row.id === item.id ? { ...row, unread: !row.unread } : row)),
                  )
                }
              >
                {item.unread ? <MailOpen /> : <Mail />}
              </button>
              {folder !== 'trash' && (
                <button
                  title="Mover para lixeira"
                  aria-label="Mover para lixeira"
                  onClick={() => move(item, 'trash')}
                >
                  <Trash2 />
                </button>
              )}
            </header>
            <article key={item.id}>
              <h2>{item.subject || '(Sem assunto)'}</h2>
              <div className="by">
                <span className="avatar">{item.outgoing ? 'S' : initials(item.name)}</span>
                <div>
                  <strong>{item.outgoing ? 'Social' : item.name}</strong>
                  <span>{item.outgoing ? 'Para ' + item.address : item.address}</span>
                </div>
                <time>{item.time}</time>
              </div>
              <p>{item.body}</p>
              {folder !== 'trash' && (
                <button className="reply" onClick={() => edit(item)}>
                  <Reply />
                  Responder
                </button>
              )}
            </article>
          </>
        ) : (
          <div className="empty">
            <MailOpen />
            <p>Selecione uma mensagem para ler.</p>
          </div>
        )}
      </main>
      <dialog ref={dialog} aria-labelledby="modal-title" onClose={() => setDraft(null)}>
        <header>
          <h2 id="modal-title">{draft ? 'Nova mensagem' : 'Contatos autorizados'}</h2>
          <button aria-label="Fechar" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </header>
        <p>Simulação local. Use apenas dados fictícios. Os dados são apagados ao recarregar.</p>
        {draft ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(true);
            }}
          >
            <label>
              Para
              <input
                type="email"
                list="contacts"
                required
                value={draft.address}
                onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              />
            </label>
            <datalist id="contacts">
              {contacts.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <label>
              Assunto
              <input
                maxLength={200}
                value={draft.subject}
                onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
              />
            </label>
            <textarea
              aria-label="Mensagem"
              placeholder="Escreva sua mensagem"
              required
              maxLength={50000}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            />
            <div className="actions">
              <button className="primary" disabled={!ensureAddress(draft.address) || !draft.body.trim()}>
                <Send />
                Simular envio
              </button>
              <button type="button" onClick={() => save(false)}>
                Salvar rascunho
              </button>
            </div>
          </form>
        ) : (
          <>
            <form
              className="add"
              onSubmit={(e) => {
                e.preventDefault();
                const input = e.currentTarget.querySelector('input')!;
                const value = ensureAddress(input.value);
                if (!value || contacts.includes(value)) {
                  input.setCustomValidity('Endereço inválido ou já cadastrado.');
                  input.reportValidity();
                  return;
                }
                setContacts([value, ...contacts]);
                e.currentTarget.reset();
              }}
            >
              <input
                aria-label="Novo contato"
                type="email"
                required
                placeholder="nome@example.invalid"
                onInput={(e) => e.currentTarget.setCustomValidity('')}
              />
              <button className="primary">Adicionar</button>
            </form>
            {contacts.map((c) => (
              <div className="contact" key={c}>
                {c}
                <button
                  aria-label={'Remover ' + c}
                  onClick={() => setContacts(contacts.filter((row) => row !== c))}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </>
        )}
      </dialog>
    </div>
  );
}
