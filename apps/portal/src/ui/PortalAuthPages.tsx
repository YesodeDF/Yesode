import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, KeyRound, Lock, Mail } from 'lucide-react';
import type { PortalUserSummary } from './PortalLayout';

export const PortalLoginPage: React.FC<{
  onAuthenticated: (user: PortalUserSummary) => void;
  initialMode?: 'login' | 'activate';
}> = ({ onAuthenticated, initialMode = 'login' }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialModeFromQuery =
    searchParams.get('mode') === 'activate' ? 'activate' : initialMode;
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
      if (!res.ok) throw new Error(data.error || 'Credenciais inválidas ou acesso suspenso.');
      if (passwordRef.current) passwordRef.current.value = '';
      if (data.user) {
        onAuthenticated(data.user);
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na autenticação.');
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
      setError('A senha de aplicação deve ter pelo menos 10 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('As senhas digitadas não coincidem.');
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
      if (!res.ok) throw new Error(data.error || 'Código de ativação inválido ou expirado.');
      if (passwordRef.current) passwordRef.current.value = '';
      if (confirmPasswordRef.current) confirmPasswordRef.current.value = '';
      if (data.user) {
        onAuthenticated(data.user);
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível ativar a conta.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF5F3] text-[#000022] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-[#E2D6D0] rounded-2xl p-8 shadow-sm">
        <div className="flex flex-col gap-2 mb-6">
          <img
            src="/brand/yesode-logo-horizontal.png"
            alt="Yesode"
            className="h-10 w-auto self-start object-contain"
          />
          <div>
            <h1 className="text-xl font-bold text-[#000022]">Portal do Cliente</h1>
            <p className="text-xs text-[#4A4E69]">Acesso exclusivo mediante ativação</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F0E7E3] border border-[#E2D6D0] mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
              mode === 'login'
                ? 'bg-[#E28413] text-white shadow-sm'
                : 'text-[#4A4E69] hover:text-[#000022]'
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
                ? 'bg-[#E28413] text-white shadow-sm'
                : 'text-[#4A4E69] hover:text-[#000022]'
            }`}
          >
            Ativar Acesso
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}

        {mode === 'login' ? (
          <form noValidate onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#000022] mb-1.5">
                E-mail corporativo
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#4A4E69] absolute left-3 top-3" />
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
                  className="w-full bg-white border border-[#CFC0B8] rounded-lg pl-9 pr-3 py-2.5 text-sm text-[#000022] focus:outline-none focus:border-[#E28413]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#000022] mb-1.5">
                Senha de aplicação
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#4A4E69] absolute left-3 top-3" />
                <input
                  ref={passwordRef}
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Sua senha de aplicação"
                  className="w-full bg-white border border-[#CFC0B8] rounded-lg pl-9 pr-3 py-2.5 text-sm text-[#000022] focus:outline-none focus:border-[#E28413]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#E28413] hover:bg-[#C9730F] disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors"
            >
              {loading ? 'Autenticando...' : 'Entrar no Portal'}
            </button>
          </form>
        ) : (
          <form noValidate onSubmit={handleActivate} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#000022] mb-1">
                E-mail convidado
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nome@empresa.com"
                className="w-full bg-white border border-[#CFC0B8] rounded-lg px-3 py-2 text-sm text-[#000022] focus:outline-none focus:border-[#E28413]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#000022] mb-1">
                Código de ativação
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#4A4E69] absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  value={activationCode}
                  onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
                  placeholder="YSD-XXXX-XXXX"
                  className="w-full bg-white border border-[#CFC0B8] rounded-lg pl-9 pr-3 py-2 text-sm font-mono uppercase text-[#000022] focus:outline-none focus:border-[#E28413]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#000022] mb-1">
                Nome completo
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nome Sobrenome"
                className="w-full bg-white border border-[#CFC0B8] rounded-lg px-3 py-2 text-sm text-[#000022] focus:outline-none focus:border-[#E28413]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#000022] mb-1">
                Definir senha de aplicação (mín. 10 caracteres)
              </label>
              <input
                ref={passwordRef}
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                placeholder="Crie sua senha"
                className="w-full bg-white border border-[#CFC0B8] rounded-lg px-3 py-2 text-sm text-[#000022] focus:outline-none focus:border-[#E28413]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#000022] mb-1">
                Confirmar senha de aplicação
              </label>
              <input
                ref={confirmPasswordRef}
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                placeholder="Repita a senha"
                className="w-full bg-white border border-[#CFC0B8] rounded-lg px-3 py-2 text-sm text-[#000022] focus:outline-none focus:border-[#E28413]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#E28413] hover:bg-[#C9730F] disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors"
            >
              {loading ? 'Ativando...' : 'Ativar Conta e Entrar'}
            </button>
          </form>
        )}

        <p className="mt-6 text-xs text-[#4A4E69] leading-relaxed">
          Primeiro acesso? Utilize a aba <strong>Ativar Acesso</strong> com o código fornecido pela
          equipe Yesode para cadastrar sua senha de aplicação.
        </p>
      </div>
    </div>
  );
};

export const PortalAdminPreviewHandlerPage: React.FC<{
  onAuthenticated: (user: PortalUserSummary) => void;
}> = ({ onAuthenticated }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = searchParams.get('token') || '';
    if (!token) {
      setError('Token de preview administrativo ausente.');
      return;
    }

    fetch('/api/portal/auth?action=admin-preview-exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok || !d?.user) {
          throw new Error(d?.error || 'Não foi possível validar o token de preview.');
        }
        onAuthenticated(d.user);
        navigate('/', { replace: true });
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Token expirado ou inválido.');
      });
  }, [navigate, onAuthenticated, searchParams]);

  return (
    <div className="min-h-screen bg-[#FBF5F3] text-[#000022] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-[#E2D6D0] rounded-2xl p-8 text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-[#000022] flex items-center justify-center text-[#E28413] mx-auto">
          <Eye className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-[#000022]">Modo Administrador</h1>
        {error ? (
          <>
            <p className="text-sm text-rose-700">{error}</p>
            <Link
              to="/login"
              className="inline-block px-4 py-2 rounded-lg bg-[#E28413] hover:bg-[#C9730F] text-white font-semibold text-xs"
            >
              Voltar ao Login do Portal
            </Link>
          </>
        ) : (
          <p className="text-sm text-[#4A4E69]">
            Validando acesso administrativo e preparando visão do cliente...
          </p>
        )}
      </div>
    </div>
  );
};
