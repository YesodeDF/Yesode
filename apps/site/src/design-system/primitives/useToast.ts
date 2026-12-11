import { useCallback, useState } from 'react';

export interface ToastMessage {
  id: string;
  severity: 'success' | 'error' | 'info';
  summary: string;
  detail: string;
}

export function useToast() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const show = useCallback(
    (msg: Omit<ToastMessage, 'id'> & { life?: number }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [
        ...prev,
        { id, severity: msg.severity, summary: msg.summary, detail: msg.detail },
      ]);
      const life = msg.life ?? 5000;
      if (typeof window !== 'undefined' && life > 0) {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((item) => item.id !== id));
        }, life);
      }
    },
    []
  );

  return { toasts, show, dismiss };
}
