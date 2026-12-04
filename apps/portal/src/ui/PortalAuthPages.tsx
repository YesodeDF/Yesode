import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import type { PortalUserSummary } from './PortalLayout';

export const PortalLoginPage: React.FC<{
  onAuthenticated: (user: PortalUserSummary) => void;
}> = ({ onAuthenticated }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const magicToken = searchParams.get('magic');

  useEffect(() => {
    if (!magicToken) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/portal/auth?action=verify-magic-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: magicToken }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Link de acesso invalido ou expirado.');
        if (!cancelled && data.user) {
          onAuthenticated(data.user);
          navigate('/');
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Falha na autenticacao.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [magicToken, navigate, onAuthenticated]);

  const handleRequestLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/portal/auth?action=request-magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Nao foi possivel enviar o link.');
      setStatusMessage(
        data.message || 'Se o e-mail estiver ativo no Portal, enviaremos um link seguro de acesso.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao solicitar acesso.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[#0B1120] border border-slate-800 rounded-2xl p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">Portal do Cliente</h1>
            <p className="text-xs text-slate-400">Acesso exclusivo para organizacoes convidadas</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">
            {error}
          </div>
        )}
        {statusMessage && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        <form onSubmit={handleRequestLink} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              E-mail corporativo convidado
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com"
                className="w-full bg-[#070B14] border border-slate-700 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-semibold py-2.5 rounded-lg text-sm transition-colors"
          >
            {loading ? 'Processando...' : 'Receber Link de Acesso'}
          </button>
        </form>

        <p className="mt-6 text-xs text-slate-500 leading-relaxed">
          O acesso ao Portal utiliza links temporarios de uso unico enviados apenas para membros
          autorizados pela equipe Yesode.
        </p>
      </div>
    </div>
  );
};

export const PortalInviteAcceptPage: React.FC<{
  onAuthenticated: (user: PortalUserSummary) => void;
}> = ({ onAuthenticated }) => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/portal/auth?action=accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, fullName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Convite invalido ou expirado.');
      if (data.user) {
        onAuthenticated(data.user);
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nao foi possivel aceitar o convite.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[#0B1120] border border-slate-800 rounded-2xl p-8">
        <div className="flex items-center gap-3 mb-5">
          <KeyRound className="w-6 h-6 text-amber-300" />
          <h1 className="text-xl font-semibold text-white">Ativar Acesso ao Portal</h1>
        </div>
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">
            {error}
          </div>
        )}
        <form onSubmit={handleAccept} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Seu nome completo</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nome Sobrenome"
              className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-semibold py-2.5 rounded-lg text-sm"
          >
            {loading ? 'Validando convite...' : 'Confirmar e Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
};
