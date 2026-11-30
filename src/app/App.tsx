import React from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { MarketingRoutes } from '@modules/marketing/presentation/MarketingRoutes';
import { AdminRoutes } from '@modules/observatory/presentation/AdminRoutes';
import { AdminLoginPage } from '@modules/observatory/presentation/AdminLoginPage';
import { ProtectedRoute } from '@shared/components/ProtectedRoute';
import { checkAndTrackAiReferral } from '@shared/utils/analytics';
import { initYesodeObservatoryClient, trackObservatoryPageview } from '@shared/utils/observatoryClient';

export const App: React.FC = () => {
  const location = useLocation();

  React.useEffect(() => {
    checkAndTrackAiReferral();
    initYesodeObservatoryClient();
  }, []);

  React.useEffect(() => {
    const p = location.pathname;
    if (p.startsWith('/admin') || p.startsWith('/login')) return;
    // Skip pre-redirect root/unlocalized paths until LanguageLayout normalizes to /:lang/*
    if (!/^\/(pt|en|es)(\/|$)/.test(p)) return;
    trackObservatoryPageview(p);
  }, [location.pathname]);

  React.useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      setTimeout(() => {
        const element = document.getElementById(id);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [location.pathname, location.hash]);

  return (
    <Routes>
      {/* Standalone Admin Login Route */}
      <Route path="/login" element={<AdminLoginPage />} />

      {/* Internal Admin & Observatory Routes */}
      <Route
        path="/admin/*"
        element={
          <ProtectedRoute>
            <AdminRoutes />
          </ProtectedRoute>
        }
      />

      {/* Public Marketing & Free Tools Routes */}
      <Route path="/*" element={<MarketingRoutes />} />
    </Routes>
  );
};

export default App;
