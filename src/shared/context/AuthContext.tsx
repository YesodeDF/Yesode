import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  setupRequired?: boolean;
}

interface AuthContextType {
  isAuthenticated: boolean;
  isCheckingAuth: boolean;
  setupRequired: boolean;
  sessionError: string | null;
  login: (pass: string) => Promise<AuthActionResult>;
  setupInitialAdmin: (password: string, email?: string) => Promise<AuthActionResult>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<AuthActionResult>;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  isLoginModalOpen: boolean;
  openLoginModal: () => void;
  closeLoginModal: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [setupRequired, setSetupRequired] = useState<boolean>(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  const refreshSession = useCallback(async () => {
    setIsCheckingAuth(true);
    setSessionError(null);
    try {
      const res = await fetch('/api/observatory/admin?action=session', {
        method: 'GET',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIsAuthenticated(false);
        setSetupRequired(false);
        setSessionError(data?.error || `Falha ao verificar sessão (HTTP ${res.status}).`);
        return;
      }
      setIsAuthenticated(Boolean(data?.authenticated));
      setSetupRequired(Boolean(data?.setupRequired));
    } catch {
      setIsAuthenticated(false);
      setSetupRequired(false);
      setSessionError('Servidor indisponível ao verificar autenticação.');
    } finally {
      setIsCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (pass: string): Promise<AuthActionResult> => {
    const trimmed = (pass || '').trim();
    if (!trimmed) {
      return { ok: false, error: 'Informe a senha de acesso.' };
    }

    try {
      const res = await fetch('/api/observatory/admin?action=login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: trimmed }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setIsAuthenticated(true);
        setSetupRequired(false);
        setSessionError(null);
        setIsLoginModalOpen(false);
        return { ok: true };
      }

      if (data?.setupRequired) {
        setSetupRequired(true);
      }
      return {
        ok: false,
        setupRequired: Boolean(data?.setupRequired),
        error: data?.error || 'Credenciais inválidas.',
      };
    } catch {
      return { ok: false, error: 'Erro de rede ao autenticar.' };
    }
  }, []);

  const setupInitialAdmin = useCallback(
    async (password: string, email?: string): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/observatory/admin?action=setup-initial-admin', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: password.trim(), email: email?.trim() }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          setIsAuthenticated(true);
          setSetupRequired(false);
          setSessionError(null);
          setIsLoginModalOpen(false);
          return { ok: true };
        }
        if (res.status === 409) {
          setSetupRequired(false);
        }
        return {
          ok: false,
          error: data?.error || 'Não foi possível cadastrar a senha inicial no Neon.',
        };
      } catch {
        return { ok: false, error: 'Erro de rede ao configurar senha no Neon.' };
      }
    },
    []
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/observatory/admin?action=change-password', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currentPassword: currentPassword.trim(),
            newPassword: newPassword.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          return {
            ok: true,
            message: data?.message || 'Senha atualizada no Neon com sucesso.',
          };
        }
        return {
          ok: false,
          error: data?.error || 'Falha ao atualizar a senha no Neon.',
        };
      } catch {
        return { ok: false, error: 'Erro de rede ao atualizar senha.' };
      }
    },
    []
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await fetch('/api/observatory/admin?action=logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // ignore network error on logout
    } finally {
      setIsAuthenticated(false);
    }
  }, []);

  const openLoginModal = () => {
    setIsLoginModalOpen(true);
    refreshSession();
  };
  const closeLoginModal = () => setIsLoginModalOpen(false);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isCheckingAuth,
        setupRequired,
        sessionError,
        login,
        setupInitialAdmin,
        changePassword,
        refreshSession,
        logout,
        isLoginModalOpen,
        openLoginModal,
        closeLoginModal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
