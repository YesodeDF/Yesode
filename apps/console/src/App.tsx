import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@yesode/shared/theme';
import { AuthProvider } from '@/auth/AuthContext';
import { ProtectedRoute } from '@/auth/ProtectedRoute';
import { AdminLoginPage } from '@/observatory/presentation/AdminLoginPage';
import { AdminRoutes } from '@/observatory/presentation/AdminRoutes';

export function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<AdminLoginPage redirectTo="/monitoring" />} />
            <Route path="/" element={<Navigate to="/monitoring" replace />} />
            <Route
              path="/*"
              element={
                <ProtectedRoute>
                  <AdminRoutes basePath="" />
                </ProtectedRoute>
              }
            />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;
