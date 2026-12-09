import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export interface ActiveClientEntry {
  id: number;
  name: string;
}

interface ActiveClientContextValue {
  openClients: ActiveClientEntry[];
  openClient: (client: ActiveClientEntry) => void;
  closeClient: (clientId: number) => void;
}

const STORAGE_KEY = 'yesode_console_open_clients_v1';

const ActiveClientContext = createContext<ActiveClientContextValue>({
  openClients: [],
  openClient: () => {},
  closeClient: () => {},
});

function readStoredClients(): ActiveClientEntry[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c && Number.isInteger(Number(c.id)) && typeof c.name === 'string')
      .map((c) => ({ id: Number(c.id), name: String(c.name) }))
      .slice(0, 5);
  } catch {
    return [];
  }
}

export const ActiveClientProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [openClients, setOpenClients] = useState<ActiveClientEntry[]>(() => readStoredClients());

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(openClients));
    } catch {
      // ignore storage errors
    }
  }, [openClients]);

  const openClient = useCallback((client: ActiveClientEntry) => {
    if (!client.id || !client.name.trim()) return;
    setOpenClients((prev) => {
      const filtered = prev.filter((c) => c.id !== client.id);
      return [{ id: client.id, name: client.name.trim() }, ...filtered].slice(0, 5);
    });
  }, []);

  const closeClient = useCallback((clientId: number) => {
    setOpenClients((prev) => prev.filter((c) => c.id !== clientId));
  }, []);

  const value = useMemo(
    () => ({ openClients, openClient, closeClient }),
    [openClients, openClient, closeClient],
  );

  return <ActiveClientContext.Provider value={value}>{children}</ActiveClientContext.Provider>;
};

export function useActiveClientTabs(): ActiveClientContextValue {
  return useContext(ActiveClientContext);
}
