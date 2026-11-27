import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  setupRequired?: boolean;
}

export interface AdminSessionUser {
  username?: string;
  email: string;
}

interface AuthContextType {
  isAuthenticated: boolean;
  isCheckingAuth: boolean;
  setupRequired: boolean;
  sessionError: string | null;
  currentUser: AdminSessionUser | null;
  login: (email: string, pass: string) => Promise<AuthActionResult>;
  setupInitialAdmins: (
    users: Array<{ email: string; password: string }>
  ) => Promise<AuthActionResult>;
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
  const [currentUser, setCurrentUser] = useState<AdminSessionUser | null>(null);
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
        setCurrentUser(null);
        setSessionError(data?.error || `Falha ao verificar sessão (HTTP ${res.status}).`);
        return;
      }
      const authed = Boolean(data?.authenticated);
      setIsAuthenticated(authed);
      setSetupRequired(Boolean(data?.setupRequired));
      setCurrentUser(
        authed && data?.email
          ? { email: String(data.email), username: data?.username ? String(data.username) : undefined }
          : null
      );
    } catch {
      setIsAuthenticated(false);
      setSetupRequired(false);
      setCurrentUser(null);
      setSessionError('Servidor indisponível ao verificar autenticação.');
    } finally {
      setIsCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (email: string, pass: string): Promise<AuthActionResult> => {
    const trimmedEmail = (email || '').trim().toLowerCase();
    const trimmedPass = (pass || '').trim();
    if (!trimmedEmail || !trimmedPass) {
      return { ok: false, error: 'Informe e-mail e senha de acesso.' };
    }

    try {
      const res = await fetch('/api/observatory/admin?action=login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password: trimmedPass }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setIsAuthenticated(true);
        setSetupRequired(false);
        setSessionError(null);
        setCurrentUser({
          email: String(data?.email || trimmedEmail),
          username: data?.username ? String(data.username) : trimmedEmail,
        });
        setIsLoginModalOpen(false);
        return { ok: true };
      }

      if (data?.setupRequired) {
        setSetupRequired(true);
      }
      return {
        ok: false,
        setupRequired: Boolean(data?.setupRequired),
        error: data?.error || 'E-mail ou senha inválidos.',
      };
    } catch {
      return { ok: false, error: 'Erro de rede ao autenticar.' };
    }
  }, []);

  const setupInitialAdmins = useCallback(
    async (users: Array<{ email: string; password: string }>): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/observatory/admin?action=setup-initial-admin', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ users }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          setIsAuthenticated(true);
          setSetupRequired(false);
          setSessionError(null);
          setCurrentUser({
            email: String(data?.email || users[0]?.email || ''),
            username: data?.username ? String(data.username) : undefined,
          });
          setIsLoginModalOpen(false);
          return { ok: true };
        }
        if (res.status === 409) {
          setSetupRequired(false);
        }
        return {
          ok: false,
          error: data?.error || 'Não foi possível cadastrar os acessos iniciais no Neon.',
        };
      } catch {
        return { ok: false, error: 'Erro de rede ao configurar acessos no Neon.' };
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
      setCurrentUser(null);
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
        currentUser,
        login,
        setupInitialAdmins,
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
