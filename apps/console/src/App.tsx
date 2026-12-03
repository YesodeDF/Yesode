import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@shared/context/ThemeContext';
import { AuthProvider } from '@shared/context/AuthContext';
import { ProtectedRoute } from '@shared/components/ProtectedRoute';
import { AdminLoginPage } from '@modules/observatory/presentation/AdminLoginPage';
import { AdminRoutes } from '@modules/observatory/presentation/AdminRoutes';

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
