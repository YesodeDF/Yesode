import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@yesode/shared/i18n';
import '@yesode/shared/theme/global.scss';
import './labs.css';
import { initYesodeObservatoryClient } from '@yesode/shared/telemetry';
import App from './App';

initYesodeObservatoryClient({
  service: 'yesode-labs',
  collectUrl:
    import.meta.env.VITE_OBSERVATORY_COLLECT_URL ||
    'https://console.yesode.com/api/observatory/collect',
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
