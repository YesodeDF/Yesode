import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import i18n from '@yesode/shared/i18n';
import { ThemeProvider } from '@yesode/shared/theme';
import { normalizeLang } from '@yesode/shared/i18n/routes';
import { LabsRoutes } from './catalog/LabsRoutes';

export async function render(url: string): Promise<string> {
  const seg = url.split('/').filter(Boolean)[0] || 'pt';
  const lang = normalizeLang(seg);
  if (i18n.language !== lang) {
    await i18n.changeLanguage(lang);
  }
  return renderToString(
    <ThemeProvider>
      <StaticRouter location={url}>
        <LabsRoutes />
      </StaticRouter>
    </ThemeProvider>
  );
}
