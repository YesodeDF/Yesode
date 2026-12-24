import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

interface ProtectedRouteProps {
  children: React.ReactElement;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { isAuthenticated, isCheckingAuth, oidcEnabled } = useAuth();
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}${location.hash}`;

  useEffect(() => {
    if (!isCheckingAuth && !isAuthenticated && oidcEnabled) {
      window.location.assign(`/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
    }
  }, [isCheckingAuth, isAuthenticated, oidcEnabled, returnTo]);

  if (isCheckingAuth || (!isAuthenticated && oidcEnabled)) {
    return (
      <div
        style={{
          minHeight: '100vh',
          backgroundColor: '#08090C',
          color: '#C4A962',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'Inter, sans-serif',
          fontSize: '0.9rem',
          letterSpacing: '0.06em',
        }}
      >
        Verifying secure Yesode session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
};
