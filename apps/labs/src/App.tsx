import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@shared/context/ThemeContext';
import { LabsRoutes } from './LabsRoutes';

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <LabsRoutes />
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
