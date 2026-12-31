import { createRoot } from 'react-dom/client';
import { SessionGate } from './SessionGate';
import './mail.css';

const root = createRoot(document.getElementById('root')!);
root.render(<SessionGate />);
