import { createRoot } from 'react-dom/client';
import { MailApp } from './MailApp';
import './mail.css';

const root = createRoot(document.getElementById('root')!);
root.render(<MailApp />);
