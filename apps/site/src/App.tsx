import React from 'react';
import { useLocation } from 'react-router-dom';
import { checkAndTrackAiReferral } from '@shared/utils/analytics';
import { initYesodeObservatoryClient, trackObservatoryPageview } from '@shared/utils/observatoryClient';
import { SiteRoutes } from './SiteRoutes';

export const App: React.FC = () => {
  const location = useLocation();

  React.useEffect(() => {
    checkAndTrackAiReferral();
    initYesodeObservatoryClient();
  }, []);

  React.useEffect(() => {
    const p = location.pathname;
    if (!/^\/(pt|en|es)(\/|$)/.test(p)) return;
    trackObservatoryPageview(p);
  }, [location.pathname]);

  React.useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      setTimeout(() => {
        const element = document.getElementById(id);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [location.pathname, location.hash]);

  return <SiteRoutes />;
};

export default App;
