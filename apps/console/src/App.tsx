import React from 'react';
import { APP_SURFACES } from '@yesode/app-surface';

export const App: React.FC = () => {
  const surface = APP_SURFACES.console;
  return (
    <main>
      <h1>{surface.name}</h1>
      <p>{surface.canonicalHost}</p>
    </main>
  );
};

export default App;
