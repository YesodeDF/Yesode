import { useCallback, useEffect, useState } from 'react';
import { getSession, mailErrorMessage, type MailSession } from './api';

type SessionState =
  | { status: 'loading' }
  | { status: 'authenticated'; session: MailSession & { csrfToken: string } }
  | { status: 'unauthenticated'; reason?: MailSession['reason'] }
  | { status: 'unavailable'; message: string };

export function useMailSession() {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void getSession(controller.signal).then(session => {
      if (controller.signal.aborted) return;
      if (session.authenticated && session.csrfToken) {
        setState({ status: 'authenticated', session: { ...session, csrfToken: session.csrfToken } });
      } else {
        setState({ status: 'unauthenticated', reason: session.reason });
      }
    }).catch(error => {
      if (!controller.signal.aborted) {
        setState({ status: 'unavailable', message: mailErrorMessage(error, 'Não foi possível verificar sua sessão. Tente novamente.') });
      }
    });
    return () => controller.abort();
  }, [attempt]);

  const expire = useCallback(() => setState({ status: 'unauthenticated', reason: 'expired' }), []);
  const signOut = useCallback(() => setState({ status: 'unauthenticated' }), []);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt(previous => previous + 1);
  }, []);

  return { state, expire, signOut, retry };
}
