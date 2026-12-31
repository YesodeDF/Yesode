import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { getSession, mailErrorMessage, type MailSession } from './api';
import { ShellSkeleton } from './components/MailSkeletons';

const Mailbox = lazy(() => import('./MailApp').then(module => ({ default: module.MailApp })));
const MailLanding = lazy(() => import('./components/MailLanding').then(module => ({ default: module.MailLanding })));

export function SessionGate() {
  const [session, setSession] = useState<MailSession | null>(null);
  const [failure, setFailure] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void getSession(controller.signal).then(result => {
      if (!controller.signal.aborted) setSession(result);
    }).catch(error => {
      if (!controller.signal.aborted) setFailure(mailErrorMessage(error, 'Não foi possível abrir o e-mail.'));
    });
    return () => controller.abort();
  }, [attempt]);

  const expire = useCallback(() => setSession({ authenticated: false, reason: 'expired' }), []);
  const signOut = useCallback(() => setSession({ authenticated: false }), []);

  if (failure) {
    return (
      <main className="session-error">
        <h1>Não foi possível abrir o e-mail</h1>
        <p role="alert">{failure}</p>
        <button type="button" className="btn-cta" onClick={() => {
          setFailure('');
          setAttempt(previous => previous + 1);
        }}>Tentar novamente</button>
      </main>
    );
  }

  if (!session) return <ShellSkeleton />;
  return (
    <Suspense fallback={<ShellSkeleton />}>
      {session.authenticated && session.csrfToken ? (
        <Mailbox session={session} csrf={session.csrfToken} onExpired={expire} onLogout={signOut} />
      ) : <MailLanding reason={session.reason} />}
    </Suspense>
  );
}
