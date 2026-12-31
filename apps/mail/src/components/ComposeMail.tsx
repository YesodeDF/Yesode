import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import { deleteDraft, mailErrorMessage, MailRequestError, saveDraft, sendMail } from '../api';
import { ensureAddress } from '../mailbox';

export interface ComposeSeed {
  id: string;
  revision: number;
  to: string;
  subject: string;
  body: string;
  replyTo?: string;
}

interface Props {
  seed: ComposeSeed;
  csrf: string;
  mailbox: string;
  noReply: boolean;
  onClose: () => void;
  onSent: (retainedDraft?: Pick<ComposeSeed, 'id' | 'revision'>) => void;
  onDraftChanged: () => void;
  onExpired: () => void;
}

export function ComposeMail({ seed, csrf, mailbox, noReply, onClose, onSent, onDraftChanged, onExpired }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [fields, setFields] = useState({ to: seed.to, subject: seed.subject, body: seed.body });
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [saved, setSaved] = useState(seed.revision > 0);
  const [showCloseOptions, setShowCloseOptions] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const [error, setError] = useState('');
  const revision = useRef(seed.revision);
  const persisted = useRef(JSON.stringify(fields));
  const pendingSave = useRef<Promise<boolean> | null>(null);
  const sendingRef = useRef(false);
  const attemptedSend = useRef<{ key: string; payload: string } | null>(null);
  const versionConflict = useRef(false);
  const dirty = JSON.stringify(fields) !== persisted.current;

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const save = useCallback(async (explicit: boolean) => {
    if (pendingSave.current) return pendingSave.current;
    const snapshot = JSON.stringify(fields);
    if (snapshot === persisted.current && (revision.current > 0 || !explicit)) return true;
    if (versionConflict.current) return false;
    setSaving(true);
    const operation = (async () => {
      try {
        const result = await saveDraft(seed.id, revision.current, fields.to, fields.subject, fields.body, csrf, seed.replyTo);
        revision.current = result.revision;
        persisted.current = snapshot;
        setSaved(true);
        onDraftChanged();
        return true;
      } catch (cause) {
        if (cause instanceof MailRequestError) {
          if (cause.status === 409) versionConflict.current = true;
          if (cause.status === 401) onExpired();
        }
        setError(mailErrorMessage(cause, 'Não foi possível salvar. Tente novamente.'));
        return false;
      } finally {
        pendingSave.current = null;
        setSaving(false);
      }
    })();
    pendingSave.current = operation;
    return operation;
  }, [csrf, fields, onDraftChanged, onExpired, seed.id, seed.replyTo]);

  useEffect(() => {
    if (!dirty || saving || sending || error || showCloseOptions) return;
    const timer = window.setTimeout(() => { void save(false); }, 900);
    return () => window.clearTimeout(timer);
  }, [dirty, saving, sending, error, showCloseOptions, save]);

  function change(key: keyof typeof fields, value: string) {
    if (!versionConflict.current) setError('');
    setFields(previous => ({ ...previous, [key]: value }));
  }

  function close() {
    if (sendingRef.current) return;
    if (dirty || saving) setShowCloseOptions(true);
    else onClose();
  }

  async function saveAndClose() {
    if (pendingSave.current && !await pendingSave.current) return;
    if (await save(false)) onClose();
  }

  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setTimeout(() => setRetryAt(0), Math.max(0, retryAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [retryAt]);

  async function submit() {
    if (sendingRef.current || retryAt || versionConflict.current) return;
    const to = ensureAddress(fields.to.trim());
    if (!to || !fields.body.trim()) {
      setError('Informe um destinatário válido e escreva sua mensagem.');
      return;
    }
    sendingRef.current = true;
    setSending(true);
    setError('');
    try {
      if (pendingSave.current) await pendingSave.current;
      const subject = fields.subject.trim() || '(Sem assunto)';
      const payload = JSON.stringify([to, subject, fields.body, seed.replyTo]);
      if (attemptedSend.current?.payload !== payload) {
        attemptedSend.current = { key: crypto.randomUUID(), payload };
      }
      await sendMail(attemptedSend.current.key, to, subject, fields.body, csrf, seed.replyTo);
      let retained: Pick<ComposeSeed, 'id' | 'revision'> | undefined;
      if (revision.current > 0) {
        try {
          await deleteDraft(seed.id, revision.current, csrf);
          onDraftChanged();
        } catch {
          retained = { id: seed.id, revision: revision.current };
        }
      }
      onSent(retained);
    } catch (cause) {
      if (cause instanceof MailRequestError && cause.status === 401) onExpired();
      if (cause instanceof MailRequestError && cause.status === 429) {
        setRetryAt(cause.retryAt ?? Date.now() + 3000);
        setError('Aguarde um momento antes de tentar novamente.');
      } else if (cause instanceof MailRequestError && (cause.status === 0 || cause.status >= 500)) {
        setError('Não foi possível confirmar o envio. Tente novamente.');
      } else if (cause instanceof MailRequestError && cause.code === 'recipient_suppressed') {
        setError('Não foi possível enviar para este destinatário.');
      } else {
        setError(mailErrorMessage(cause, 'Não foi possível enviar. Tente novamente.'));
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return (
    <dialog ref={dialog} className="compose-dialog" aria-labelledby="compose-title"
      onCancel={event => { event.preventDefault(); close(); }}>
      <form className="compose-form" onSubmit={event => { event.preventDefault(); void submit(); }}>
        <header className="dialog-header">
          <h2 id="compose-title">{seed.revision ? 'Editar rascunho' : seed.replyTo ? 'Responder' : 'Nova mensagem'}</h2>
          <button type="button" className="icon-btn" aria-label="Fechar" disabled={sending} onClick={close}><X size={20} /></button>
        </header>
        <div className="compose-fields">
          {noReply && <p className="noreply-note">Enviando de <strong>{mailbox}</strong>. Este endereço não recebe respostas.</p>}
          <label>Para
            <input type="email" value={fields.to} placeholder="nome@exemplo.com" disabled={sending}
              autoComplete="off" autoCapitalize="none" onChange={event => change('to', event.target.value)} />
          </label>
          <label>Assunto
            <input maxLength={200} value={fields.subject} disabled={sending}
              onChange={event => change('subject', event.target.value)} />
          </label>
          <label className="compose-body">Mensagem
            <textarea aria-label="Mensagem" value={fields.body} disabled={sending} placeholder="Escreva sua mensagem"
              onChange={event => change('body', event.target.value)} />
          </label>
        </div>
        <footer className="compose-footer">
          {showCloseOptions && <div className="compose-close-options">
            <p>Você quer salvar as alterações antes de fechar?</p>
            <button type="button" onClick={() => void saveAndClose()} disabled={versionConflict.current || saving}>Salvar e fechar</button>
            <button type="button" onClick={onClose} disabled={saving}>Descartar alterações</button>
            <button type="button" onClick={() => setShowCloseOptions(false)}>Continuar escrevendo</button>
          </div>}
          {error && <p className="compose-error" role="alert">{error}</p>}
          {versionConflict.current && (
            <button type="button" className="btn-link" onClick={onClose}>Fechar e manter a versão salva</button>
          )}
          <p className="draft-status" role="status">
            {saving ? 'Salvando rascunho…' : saved && !dirty ? 'Rascunho salvo.' : dirty ? 'Alterações pendentes' : ''}
          </p>
          <div className="compose-actions">
            <button type="button" className="btn-outline" disabled={saving || sending || versionConflict.current}
              onClick={() => { setError(''); void save(true); }}>Salvar rascunho</button>
            <button type="submit" className="btn-cta" disabled={sending || !!retryAt || versionConflict.current}>
              <Send size={16} /> {sending ? 'Enviando…' : 'Enviar'}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
