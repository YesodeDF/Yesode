import { useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ThemeProvider } from '@yesode/shared/theme';
import { AuthProvider } from '@/auth/AuthContext';
import { ProtectedRoute } from '@/auth/ProtectedRoute';
import { AdminLoginPage } from '@/observatory/presentation/AdminLoginPage';
import { AdminRoutes } from '@/observatory/presentation/AdminRoutes';
import { ToastProvider } from '@/presentation/components/ToastProvider';
import {
  ConsoleLangContext,
  getSavedConsoleLang,
  saveConsoleLang,
  type ConsoleLang,
} from '@/i18n/consoleLocale';

export function App() {
  const { i18n } = useTranslation();
  const [lang, setLangState] = useState<ConsoleLang>(() => getSavedConsoleLang());

  useEffect(() => {
    void i18n.changeLanguage(lang);
  }, [lang, i18n]);

  const langCtx = useMemo(
    () => ({
      lang,
      setLang: (next: ConsoleLang) => {
        setLangState(next);
        saveConsoleLang(next);
        void i18n.changeLanguage(next);
      },
    }),
    [lang, i18n],
  );

  return (
    <ConsoleLangContext.Provider value={langCtx}>
      <AuthProvider>
        <ThemeProvider>
          <ToastProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<AdminLoginPage redirectTo="/" />} />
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
          </ToastProvider>
        </ThemeProvider>
      </AuthProvider>
    </ConsoleLangContext.Provider>
  );
}

export default App;
