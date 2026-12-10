import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@yesode/shared/i18n';
import './console.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
