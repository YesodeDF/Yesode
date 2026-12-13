import { SearchWorkspace } from './search-intelligence/presentation/SearchWorkspace';
import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@yesode/shared/theme';
import { PortalLayout, type PortalUserSummary } from './ui/PortalLayout';
import { PortalAdminPreviewHandlerPage, PortalLoginPage } from './ui/PortalAuthPages';
import { PortalOverviewPage } from './ui/PortalOverviewPage';
import { PortalNewsPage } from './ui/PortalNewsPage';
import { PortalFeedbackPage } from './ui/PortalFeedbackPage';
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

  const handleSwitchCompany = async (companyId: number) => {
    const res = await fetch('/api/portal/auth?action=admin-switch-company', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.user) setUser(data.user);
    }
  };

  if (booting) {
    return (
      <ThemeProvider>
        <div className="min-h-screen bg-brand-canvas text-brand-muted flex items-center justify-center text-sm">
          Validando sessão segura do Portal...
        </div>
      </ThemeProvider>
    );
  }

  const canWrite = user ? user.role === 'client_owner' || user.role === 'client_member' : false;

  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<PortalLoginPage onAuthenticated={setUser} />} />
          <Route path="/activate" element={<PortalLoginPage onAuthenticated={setUser} initialMode="activate" />} />
          <Route path="/invite/:token" element={<PortalLoginPage onAuthenticated={setUser} initialMode="activate" />} />
          <Route
            path="/admin-preview"
            element={<PortalAdminPreviewHandlerPage onAuthenticated={setUser} />}
          />
          {user ? (
            <Route
              element={
                <PortalLayout
                  user={user}
                  onLogout={handleLogout}
                  onSwitchCompany={handleSwitchCompany}
                />
              }
            >
              <Route path="/" element={<PortalOverviewPage />} />
              <Route path="/search-intelligence" element={<SearchWorkspace />} />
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
              <Route path="/news" element={<PortalNewsPage />} />
              <Route path="/feedback" element={<PortalFeedbackPage canWrite={canWrite} />} />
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
    </ThemeProvider>
  );
}
