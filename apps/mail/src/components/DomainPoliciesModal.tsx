import { useEffect, useRef } from 'react';
import { MessageListSkeleton } from './MailSkeletons';
import { Ban, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import type { DomainPoliciesOverview } from '../api';

interface Props {
  overview: DomainPoliciesOverview | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
  busyDomain: string | null;
  onClose: () => void;
  onDecide: (domain: string, decision: 'approve' | 'block') => void;
}

const GROUP_LABELS: Array<{
  key: 'pending' | 'official' | 'approved' | 'blocked';
  title: string;
  description: string;
}> = [
  {
    key: 'pending',
    title: 'Aguardando aceite',
    description:
      'Mensagens de remetentes ainda não aprovados ficam em Solicitações até sua decisão.',
  },
  {
    key: 'official',
    title: 'Domínios oficiais (Redes Sociais)',
    description: 'Mensagens verificadas desses domínios entram diretamente na Caixa de Entrada.',
  },
  {
    key: 'approved',
    title: 'Domínios aprovados manualmente',
    description: 'Liberados por você para entregar diretamente na Caixa de Entrada.',
  },
  {
    key: 'blocked',
    title: 'Domínios bloqueados',
    description: 'Novas mensagens desses domínios são recusadas no recebimento.',
  },
];

export function DomainPoliciesModal({
  overview,
  loading,
  error,
  onRetry,
  busyDomain,
  onClose,
  onDecide,
}: Props) {
  const policies = overview?.policies ?? [];
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);

  return (
    <dialog ref={dialog} className="domain-modal" aria-labelledby="domain-policies-title"
      onCancel={event => { event.preventDefault(); onClose(); }}>
        <header className="dialog-header">
          <h3 id="domain-policies-title">
            <ShieldCheck size={18} /> Domínios permitidos
          </h3>
          <button type="button" className="icon-btn" aria-label="Fechar" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className="domain-modal-body">
          {overview?.sendProfile === 'no_reply' && (
            <p className="noreply-note">
              As respostas a este endereço não são recebidas. Mensagens verificadas de domínios permitidos entram na caixa.
            </p>
          )}

          {error && <div className="list-feedback" role="alert">{error}
            <button type="button" onClick={onRetry}>Tentar novamente</button>
          </div>}
          {loading && !overview ? (
            <MessageListSkeleton rows={4} label="Carregando domínios" />
          ) : !overview ? null : (
            GROUP_LABELS.map((group) => {
              const items = policies.filter((p) => p.status === group.key);
              return (
                <section key={group.key} className="domain-group">
                  <div className="domain-group-head">
                    <h4>
                      {group.title} <span className="count-pill">{items.length}</span>
                    </h4>
                    <p>{group.description}</p>
                  </div>

                  {items.length === 0 ? (
                    <p className="domain-empty">Nenhum domínio nesta lista.</p>
                  ) : (
                    <ul className="domain-list">
                      {items.map((item) => (
                        <li key={item.domain} className={`domain-item status-${item.status}`}>
                          <div>
                            <strong>{item.domain}</strong>
                            <small>
                              {item.status === 'pending' &&
                                `${item.pendingMessageCount} mensagem(ns) aguardando aceite`}
                              {item.status === 'official' && 'Lista oficial · Redes sociais'}
                              {item.status === 'approved' && 'Aprovado manualmente'}
                              {item.status === 'blocked' && 'Novas mensagens bloqueadas'}
                            </small>
                          </div>
                          <div className="domain-actions">
                            {item.status !== 'approved' && item.status !== 'official' && (
                              <button
                                type="button"
                                className="btn-domain-approve"
                                disabled={busyDomain === item.domain}
                                onClick={() => onDecide(item.domain, 'approve')}
                              >
                                <CheckCircle2 size={14} /> Aceitar
                              </button>
                            )}
                            {item.status !== 'blocked' && (
                              <button
                                type="button"
                                className="btn-domain-block"
                                disabled={busyDomain === item.domain}
                                onClick={() => onDecide(item.domain, 'block')}
                              >
                                <Ban size={14} /> Bloquear
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })
          )}
        </div>
    </dialog>
  );
}
