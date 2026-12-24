import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { adminFetch } from '@/auth/adminFetch';

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  setupRequired?: boolean;
  totpRequired?: boolean;
}

export interface AdminSessionUser {
  username?: string;
  email: string;
  totpEnabled?: boolean;
}

interface AuthContextType {
  isAuthenticated: boolean;
  isCheckingAuth: boolean;
  oidcEnabled: boolean;
  setupRequired: boolean;
  sessionError: string | null;
  currentUser: AdminSessionUser | null;
  login: (email: string, pass: string, totpCode?: string) => Promise<AuthActionResult>;
  setupInitialAdmins: (
    users: Array<{ email: string; password: string }>,
    setupToken?: string
  ) => Promise<AuthActionResult>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<AuthActionResult>;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  isLoginModalOpen: boolean;
  openLoginModal: () => void;
  closeLoginModal: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DB_CODE_MESSAGES: Record<string, string> = {
  NO_DATABASE_URL: 'Database connection is not configured in this environment.',
  DB_AUTH_FAILED: 'Database rejected the configured credentials.',
  DB_UNREACHABLE: 'Database host is unreachable or timed out.',
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [oidcEnabled, setOidcEnabled] = useState<boolean>(false);
  const [setupRequired, setSetupRequired] = useState<boolean>(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AdminSessionUser | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  const refreshSession = useCallback(async () => {
    setIsCheckingAuth(true);
    setSessionError(null);
    try {
      const oidcRes = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });
      if (oidcRes.ok) {
        const oidcData = (await oidcRes.json().catch(() => null)) as {
          oidcEnabled?: boolean;
          authenticated?: boolean;
          email?: string | null;
        } | null;
        if (oidcData?.oidcEnabled === true) {
          setOidcEnabled(true);
          const authenticated = Boolean(oidcData.authenticated);
          setIsAuthenticated(authenticated);
          setCurrentUser(
            authenticated && oidcData.email ? { email: String(oidcData.email) } : null
          );
          setSetupRequired(false);
          return;
        }
      }
      setOidcEnabled(false);

      const res = await fetch('/api/observatory/admin?action=session', {
        method: 'GET',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setIsAuthenticated(false);
        setSetupRequired(false);
        setCurrentUser(null);
        const mapped = data?.code ? DB_CODE_MESSAGES[String(data.code)] : undefined;
        const fallbackMsg =
          res.status === 503
            ? 'Database service unavailable on the server.'
            : `Failed to verify session (HTTP ${res.status}).`;
        setSessionError(mapped || data?.error || fallbackMsg);
        return;
      }
      const authed = Boolean(data?.authenticated);
      setIsAuthenticated(authed);
      setSetupRequired(Boolean(data?.setupRequired));
      setCurrentUser(
        authed && data?.email
          ? {
              email: String(data.email),
              username: data?.username ? String(data.username) : undefined,
              totpEnabled: Boolean(data?.totpEnabled),
            }
          : null
      );
    } catch {
      setIsAuthenticated(false);
      setSetupRequired(false);
      setCurrentUser(null);
      setSessionError('Authentication server unreachable. Ensure the API server is running.');
    } finally {
      setIsCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(
    async (email: string, pass: string, totpCode?: string): Promise<AuthActionResult> => {
      const trimmedEmail = (email || '').trim().toLowerCase();
    const rawPass = pass || '';
    if (!trimmedEmail || !rawPass) {
      return { ok: false, error: 'Please provide both email and password.' };
    }

    try {
      const res = await fetch('/api/observatory/admin?action=login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'yesode-admin',
        },
        body: JSON.stringify({
          email: trimmedEmail,
          password: rawPass,
          ...(totpCode ? { totpCode: totpCode.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data?.authenticated) {
        setIsAuthenticated(true);
        setSetupRequired(false);
        setSessionError(null);
        setCurrentUser({
          email: String(data?.email || trimmedEmail),
          username: data?.username ? String(data.username) : trimmedEmail,
          totpEnabled: Boolean(data?.totpEnabled),
        });
        setIsLoginModalOpen(false);
        return { ok: true };
      }

      if (data?.totpRequired) {
        return {
          ok: false,
          totpRequired: true,
          error: data?.error ? String(data.error) : undefined,
        };
      }

      if (data?.setupRequired) {
        setSetupRequired(true);
      }
      const mapped = data?.code ? DB_CODE_MESSAGES[String(data.code)] : undefined;
      return {
        ok: false,
        setupRequired: Boolean(data?.setupRequired),
        error:
          mapped ||
          data?.error ||
          (res.status === 503
            ? 'Database service unavailable on the server.'
            : 'Invalid email or password.'),
      };
    } catch {
      return { ok: false, error: 'Network error while authenticating. Check API availability.' };
    }
  }, []);

  const setupInitialAdmins = useCallback(
    async (
      users: Array<{ email: string; password: string }>,
      setupToken?: string
    ): Promise<AuthActionResult> => {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'yesode-admin',
        };
        if (setupToken) {
          headers['X-Setup-Token'] = setupToken.trim();
        }
        const res = await fetch('/api/observatory/admin?action=setup-initial-admin', {
          method: 'POST',
          credentials: 'include',
          headers,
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
          error: data?.error || 'Unable to register initial admin access.',
        };
      } catch {
        return { ok: false, error: 'Network error while configuring initial access.' };
      }
    },
    []
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<AuthActionResult> => {
      try {
        const res = await adminFetch('/api/observatory/admin?action=change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currentPassword,
            newPassword,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          return {
            ok: true,
            message: data?.message || 'Password updated successfully.',
          };
        }
        return {
          ok: false,
          error: data?.error || 'Failed to update password.',
        };
      } catch {
        return { ok: false, error: 'Network error while updating password.' };
      }
    },
    []
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await fetch(oidcEnabled ? '/api/auth/logout' : '/api/observatory/admin?action=logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'yesode-admin' },
      });
    } catch {
      // ignore network error on logout
    } finally {
      setIsAuthenticated(false);
      setCurrentUser(null);
    }
  }, [oidcEnabled]);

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
        oidcEnabled,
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
