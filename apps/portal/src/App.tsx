import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PortalLayout, type PortalUserSummary } from './ui/PortalLayout';
import { PortalLoginPage } from './ui/PortalAuthPages';
import { PortalOverviewPage } from './ui/PortalOverviewPage';
import {
  PortalDeliverablesPage,
  PortalProjectDetailPage,
  PortalProjectsListPage,
} from './ui/PortalProjectsPages';
import {
  PortalNewRequestPage,
  PortalRequestDetailPage,
  PortalRequestsListPage,
} from './ui/PortalRequestsPages';
import {
  PortalFinancePage,
  PortalMeetingsPage,
  PortalProfilePage,
} from './ui/PortalSecondaryPages';

export default function App() {
  const [user, setUser] = useState<PortalUserSummary | null>(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    fetch('/api/portal/auth?action=me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setUser(d.user);
      })
      .catch(() => {})
      .finally(() => setBooting(false));
  }, []);

  const handleLogout = async () => {
    await fetch('/api/portal/auth?action=logout', { method: 'POST' });
    setUser(null);
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#070B14] text-slate-400 flex items-center justify-center text-sm">
        Validando sessao segura do Portal...
      </div>
    );
  }

  const canWrite = user ? user.role === 'client_owner' || user.role === 'client_member' : false;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<PortalLoginPage onAuthenticated={setUser} />} />
        <Route path="/activate" element={<PortalLoginPage onAuthenticated={setUser} initialMode="activate" />} />
        <Route path="/invite/:token" element={<PortalLoginPage onAuthenticated={setUser} initialMode="activate" />} />
        {user ? (
          <Route element={<PortalLayout user={user} onLogout={handleLogout} />}>
            <Route path="/" element={<PortalOverviewPage />} />
            <Route path="/projects" element={<PortalProjectsListPage />} />
            <Route path="/projects/:projectId" element={<PortalProjectDetailPage />} />
            <Route
              path="/projects/:projectId/deliverables"
              element={<PortalDeliverablesPage canWrite={canWrite} />}
            />
            <Route path="/requests" element={<PortalRequestsListPage canWrite={canWrite} />} />
            <Route
              path="/requests/new"
              element={canWrite ? <PortalNewRequestPage /> : <Navigate to="/requests" replace />}
            />
            <Route path="/requests/:requestId" element={<PortalRequestDetailPage canWrite={canWrite} />} />
            <Route path="/meetings" element={<PortalMeetingsPage />} />
            <Route path="/finance" element={<PortalFinancePage />} />
            <Route path="/profile" element={<PortalProfilePage user={user} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        ) : (
          <Route path="*" element={<Navigate to="/login" replace />} />
        )}
      </Routes>
    </BrowserRouter>
  );
}
