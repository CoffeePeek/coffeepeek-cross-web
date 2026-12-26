import React, { useEffect, useState } from 'react';
import { analyticsUrl } from './lib/analytics';
import { BrowserRouter, useNavigate, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { AppRoutes } from './routes/AppRoutes';
import { queryClient } from './lib/queryClient';
import CookieBanner from './components/CookieBanner';
import Footer from './components/Footer';
import { ScrollToTop } from './components/ScrollToTop';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { Analytics } from '@vercel/analytics/react';
import { LEGAL_ROUTES } from './constants/legalRoutes';
import { getLandingRedirect } from './utils/landingRedirect';
import ProductAnalytics from './components/ProductAnalytics';
import { usePageTitle } from './hooks/usePageTitle';
import WebSessionBoundary from './components/WebSessionBoundary';
import { ANALYTICS_CONSENT_EVENT, ANALYTICS_CONSENT_KEY, getAnalyticsConsent } from './lib/analyticsConsent';

const RouteMetadata = () => {
  usePageTitle('');
  return null;
};

// Preserve existing email confirmation links without redirecting signed-in visitors away from home.
const AuthRedirect: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  
  useEffect(() => {
    const target = getLandingRedirect(location.pathname, location.search, false);
    if (target) navigate(target, { replace: true });
  }, [location.pathname, location.search, navigate]);
  
  return null;
};

const AppContent: React.FC<{ prerendered: boolean }> = ({ prerendered }) => {
  const { pathname } = useLocation();
  const [analyticsAccepted, setAnalyticsAccepted] = useState(() => getAnalyticsConsent() === 'accepted');

  useEffect(() => {
    const sync = () => setAnalyticsAccepted(getAnalyticsConsent() === 'accepted');
    const onStorage = (event: StorageEvent) => {
      if (event.key === ANALYTICS_CONSENT_KEY || event.key === null) sync();
    };
    window.addEventListener(ANALYTICS_CONSENT_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return (
    <>
      <RouteMetadata />
      <ScrollToTop prerendered={prerendered} />
      <ProductAnalytics />
      <AuthRedirect />
      <AppRoutes />
      {pathname !== LEGAL_ROUTES.index && <Footer city={pathname === '/new'} />}
      <CookieBanner />
      {analyticsAccepted && (
        <>
          <SpeedInsights beforeSend={event => ({ ...event, url: analyticsUrl(event.url) })} />
          <Analytics beforeSend={event => ({ ...event, url: analyticsUrl(event.url) })} />
        </>
      )}
    </>
  );
};

export const AppProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>{children}</ThemeProvider>
  </QueryClientProvider>
);

/** Everything below the router; shared with the build-time prerender so hydration matches. */
export const AppShell: React.FC<{ prerendered?: boolean }> = ({ prerendered = false }) => (
  <WebSessionBoundary prerendered={prerendered}>
    <ToastProvider>
      <AppContent prerendered={prerendered} />
    </ToastProvider>
  </WebSessionBoundary>
);

const App: React.FC<{ prerendered?: boolean }> = ({ prerendered }) => (
  <AppProviders>
    <BrowserRouter><AppShell prerendered={prerendered} /></BrowserRouter>
  </AppProviders>
);

export default App;
