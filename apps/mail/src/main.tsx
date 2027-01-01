import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { useMailSession } from './SessionGate';
import { MailLanding } from './components/MailLanding';
import { ShellSkeleton } from './components/MailSkeletons';
import './mail.css';

const Mailbox = lazy(() => import('./MailApp').then(module => ({ default: module.MailApp })));

function MailApplication() {
  const { state, expire, signOut, retry } = useMailSession();
  if (state.status === 'authenticated') {
    return <Suspense fallback={<ShellSkeleton />}>
      <Mailbox session={state.session} csrf={state.session.csrfToken} onExpired={expire} onLogout={signOut} />
    </Suspense>;
  }
  return <MailLanding
    reason={state.status === 'unauthenticated' ? state.reason : undefined}
    availability={state.status === 'unavailable' ? state.message : undefined}
    onRetry={retry}
  />;
}

const root = createRoot(document.getElementById('root')!);
root.render(<MailApplication />);
