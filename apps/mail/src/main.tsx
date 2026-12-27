import { createRoot } from 'react-dom/client';
import { APP_SURFACES } from '@yesode/shared/app-surface';
import { pilotAllowed } from './mailbox';
import './mail.css';

const root = createRoot(document.getElementById('root')!);
if (import.meta.env.DEV && pilotAllowed(location.hostname, import.meta.env.DEV)) {
  void import('./Pilot').then(({ Pilot }) => root.render(<Pilot />));
} else {
  root.render(
    <main className="closed">
      <b>Yesode Mail</b>
      <h1>Acesso indisponível</h1>
      {location.hostname === APP_SURFACES.mail.canonicalHost && (
        <p>A integração com o Yesode Identity está em preparação.</p>
      )}
    </main>,
  );
}
