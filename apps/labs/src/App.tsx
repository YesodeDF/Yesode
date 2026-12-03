import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@yesode/shared/theme';
import { LabsRoutes } from './catalog/LabsRoutes';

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
