import { Ban, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import type { DomainPoliciesOverview } from '../api';

interface Props {
  overview: DomainPoliciesOverview | null;
  loading: boolean;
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
      'E-mails autenticados por DMARC vindos de domínios fora da lista oficial ficam retidos em Solicitações até sua decisão.',
  },
  {
    key: 'official',
    title: 'Domínios oficiais (Redes Sociais)',
    description: 'Entram diretamente na Caixa de Entrada quando autenticados por DMARC.',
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
  busyDomain,
  onClose,
  onDecide,
}: Props) {
  const policies = overview?.policies ?? [];

  return (
    <div
      className="welcome-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="domain-policies-title"
    >
      <div className="domain-modal">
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
              <strong>Modo No-Reply ativo:</strong> envios saem liberados para qualquer destinatário
              com aviso automático de não-resposta. O recebimento direto na Entrada aceita apenas
              domínios oficiais ou aprovados com DMARC válido.
            </p>
          )}

          {loading ? (
            <p className="domain-empty">Carregando lista de domínios…</p>
          ) : (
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
                              {item.status === 'blocked' && 'Bloqueado no ingresso'}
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
      </div>
    </div>
  );
}
