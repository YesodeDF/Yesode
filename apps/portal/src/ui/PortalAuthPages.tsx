import React, { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import { AuroraBackground, ShinyText, SpotlightCard } from '@yesode/shared/reactbits';
import type { PortalUserSummary } from './PortalLayout';

export const PortalLoginPage: React.FC<{
  onAuthenticated: (user: PortalUserSummary) => void;
  initialMode?: 'login' | 'activate';
}> = ({ onAuthenticated, initialMode = 'login' }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialModeFromQuery = searchParams.get('mode') === 'activate' ? 'activate' : initialMode;
  const [mode, setMode] = useState<'login' | 'activate'>(initialModeFromQuery);
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [fullName, setFullName] = useState('');
  const [activationCode, setActivationCode] = useState(searchParams.get('code') || '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Uncontrolled password refs prevent password exposure in React DevTools / DOM value attributes
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const password = passwordRef.current?.value || '';
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/portal/auth?action=login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Credenciais invalidas ou acesso suspenso.');
      if (passwordRef.current) passwordRef.current.value = '';
      if (data.user) {
        onAuthenticated(data.user);
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na autenticacao.');
    } finally {
      setLoading(false);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Informe um e-mail válido.');
      return;
    }
    if (!activationCode.trim()) {
      setError('Informe o código de ativação recebido.');
      return;
    }
    const password = passwordRef.current?.value || '';
    const confirm = confirmPasswordRef.current?.value || '';
    if (password.length < 10) {
      setError('A senha de aplicacao deve ter pelo menos 10 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('As senhas digitadas nao coincidem.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/portal/auth?action=activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, activationCode, fullName, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Codigo de ativacao invalido ou expirado.');
      if (passwordRef.current) passwordRef.current.value = '';
      if (confirmPasswordRef.current) confirmPasswordRef.current.value = '';
      if (data.user) {
        onAuthenticated(data.user);
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nao foi possivel ativar a conta.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuroraBackground className="min-h-screen bg-[#070B14] text-slate-100 flex items-center justify-center p-6">
      <SpotlightCard className="w-full max-w-md bg-[#0B1120]/95 border border-slate-800 rounded-2xl p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white">Portal do Cliente</h1>
            <p className="text-xs text-slate-400">
              <ShinyText>Acesso exclusivo mediante ativacao</ShinyText>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070B14] border border-slate-800 mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
              mode === 'login'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('activate');
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
              mode === 'activate'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Ativar Acesso
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">
            {error}
          </div>
        )}

        {mode === 'login' ? (
          <form noValidate onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                E-mail corporativo
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    const v = e.target.value;
                    setEmail(v);
                    if (v.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) {
                      setError('Informe um e-mail válido.');
                    } else if (error?.includes('e-mail')) {
                      setError(null);
                    }
                  }}
                  placeholder="nome@empresa.com"
                  className="w-full bg-[#070B14] border border-slate-700 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Senha de aplicacao
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  ref={passwordRef}
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Sua senha de aplicacao"
                  className="w-full bg-[#070B14] border border-slate-700 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-semibold py-2.5 rounded-lg text-sm transition-colors"
            >
              {loading ? 'Autenticando...' : 'Entrar no Portal'}
            </button>
          </form>
        ) : (
          <form noValidate onSubmit={handleActivate} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                E-mail convidado
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com"
                className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Codigo de ativacao
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={activationCode}
                  onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
                  placeholder="YSD-XXXX-XXXX"
                  className="w-full bg-[#070B14] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm font-mono uppercase text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Nome completo
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nome Sobrenome"
                className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Definir senha de aplicacao (min. 10 caracteres)
              </label>
              <input
                ref={passwordRef}
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                placeholder="Crie sua senha"
                className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Confirmar senha de aplicacao
              </label>
              <input
                ref={confirmPasswordRef}
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                placeholder="Repita a senha"
                className="w-full bg-[#070B14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-semibold py-2.5 rounded-lg text-sm transition-colors"
            >
              {loading ? 'Ativando...' : 'Ativar Conta e Entrar'}
            </button>
          </form>
        )}

        <p className="mt-6 text-xs text-slate-500 leading-relaxed">
          Primeiro acesso? Utilize a aba <strong>Ativar Acesso</strong> com o codigo fornecido pela
          equipe Yesode para cadastrar sua senha de aplicacao.
        </p>
      </SpotlightCard>
    </AuroraBackground>
  );
};
