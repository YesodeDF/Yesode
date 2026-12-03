import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@shared/i18n';
import '@/app/index.scss';
import { initYesodeObservatoryClient } from '@shared/utils/observatoryClient';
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
