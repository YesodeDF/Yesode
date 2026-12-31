import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { mailErrorMessage, submitAccessRequest } from '../api';

export function AccessRequest({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [fields, setFields] = useState({ name: '', email: '', companyName: '', message: '', website: '' });
  const [errors, setErrors] = useState({ name: '', email: '' });
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);

  function close() {
    if (pending) return;
    const dirty = fields.name || fields.email || fields.companyName || fields.message;
    if (submitted || !dirty || window.confirm('Descartar as informações preenchidas?')) onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    const name = fields.name.trim();
    const email = fields.email.trim();
    const invalid = {
      name: name.length < 2 ? 'Informe seu nome completo.' : '',
      email: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'Informe um e-mail válido.' : '',
    };
    setErrors(invalid);
    if (invalid.name || invalid.email) {
      dialog.current?.querySelector<HTMLInputElement>(invalid.name ? '#access-name' : '#access-email')?.focus();
      return;
    }
    setError('');
    setPending(true);
    try {
      await submitAccessRequest({ ...fields, name, email });
      setSubmitted(true);
    } catch (cause) {
      setError(mailErrorMessage(cause, 'Não foi possível enviar sua solicitação. Tente novamente.'));
    } finally { setPending(false); }
  }

  function input(key: keyof typeof fields, value: string) {
    setFields(previous => ({ ...previous, [key]: value }));
    if (key === 'name' || key === 'email') setErrors(previous => ({ ...previous, [key]: '' }));
  }

  return <dialog className="access-dialog" ref={dialog} aria-labelledby="access-title"
    onCancel={event => { event.preventDefault(); close(); }}>
    <header className="dialog-header">
      <h2 id="access-title">Solicitar acesso</h2>
      <button type="button" className="icon-btn" aria-label="Fechar" disabled={pending} onClick={close}><X /></button>
    </header>
    {submitted ? <div className="access-success" role="status">
      <CheckCircle2 size={32} />
      <h3>Solicitação recebida.</h3>
      <p>Entraremos em contato pelo e-mail informado.</p>
      <button type="button" className="btn-cta" onClick={onClose}>Concluir</button>
    </div> : <form className="access-form" noValidate onSubmit={event => void submit(event)}>
      <label className="honeypot" aria-hidden="true">Site
        <input tabIndex={-1} autoComplete="off" value={fields.website} onChange={e => input('website',e.target.value)} />
      </label>
      <label>Nome completo
        <input id="access-name" required autoComplete="name" maxLength={140} value={fields.name}
          aria-invalid={!!errors.name} aria-describedby={errors.name ? 'name-error' : undefined}
          onChange={e => input('name',e.target.value)} />
        {errors.name && <span role="alert" id="name-error" className="field-error">{errors.name}</span>}
      </label>
      <label>E-mail para contato
        <input id="access-email" required type="email" inputMode="email" autoComplete="email" maxLength={180}
          value={fields.email} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-error' : undefined}
          onChange={e => input('email',e.target.value)} />
        {errors.email && <span role="alert" id="email-error" className="field-error">{errors.email}</span>}
      </label>
      <label>Organização (opcional)
        <input autoComplete="organization" maxLength={160} value={fields.companyName}
          onChange={e => input('companyName',e.target.value)} />
      </label>
      <label>Como pretende usar o e-mail? (opcional)
        <textarea rows={3} maxLength={2000} value={fields.message} onChange={e => input('message',e.target.value)} />
      </label>
      {error && <p role="alert" className="field-error">{error}</p>}
      <p className="privacy-micro">Usaremos seus dados para avaliar o pedido e entrar em contato sobre o convite.</p>
      <div className="dialog-actions">
        <button type="button" className="btn-outline" disabled={pending} onClick={close}>Cancelar</button>
        <button type="submit" className="btn-cta" disabled={pending}>{pending ? 'Enviando…' : 'Enviar solicitação'}</button>
      </div>
    </form>}
  </dialog>;
}
