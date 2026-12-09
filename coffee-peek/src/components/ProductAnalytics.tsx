import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useUser } from '../contexts/UserContext';
import { syncAnalytics, ANALYTICS_READY_EVENT } from '../lib/analytics';
import { ANALYTICS_CONSENT_EVENT, getAnalyticsConsent } from '../lib/analyticsConsent';
import { attributionApi } from '../api/attribution';
import { configureAttribution, getAttribution, readAttributionMarker } from '../lib/attribution';

export default function ProductAnalytics() {
  const { user, isLoading } = useUser();
  const { pathname, search, key } = useLocation();
  const [consentVersion, setConsentVersion] = useState(0);
  const consent = getAnalyticsConsent() === 'accepted';
  const environmentEnabled = import.meta.env.PROD || import.meta.env.VITE_POSTHOG_ENABLE_DEV === 'true';
  const capabilitiesEnabled = environmentEnabled && consent;
  const preference = useQuery({
    queryKey: ['analytics-preference', user?.id],
    queryFn: ({ signal }) => attributionApi.preference(signal),
    enabled: consent && !isLoading && !!user?.id,
    staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: true,
  });
  const capabilities = useQuery({
    queryKey: ['attribution-capabilities', user?.id ?? 'guest'], queryFn: ({ signal }) => attributionApi.capabilities(signal),
    enabled: capabilitiesEnabled,
    staleTime: 60_000, retry: false, refetchOnWindowFocus: true,
  });
  const accountAllowed = !user?.id || !preference.isFetching && !preference.isError && preference.data?.accountId === user.id && preference.data.enabled === true;

  useEffect(() => {
    if (getAnalyticsConsent() === 'declined') getAttribution().withdraw();
    const refreshConsent = () => {
      if (getAnalyticsConsent() !== 'accepted') getAttribution().withdraw();
      setConsentVersion(value => value + 1);
    };
    window.addEventListener(ANALYTICS_CONSENT_EVENT, refreshConsent);
    window.addEventListener('storage', refreshConsent);
    return () => {
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, refreshConsent);
      window.removeEventListener('storage', refreshConsent);
    };
  }, []);

  useEffect(() => {
    readAttributionMarker();
  }, [pathname, search]);

  useEffect(() => {
    const resume = () => {
      getAttribution().retryRevocations();
      void getAttribution().flush();
    };
    window.addEventListener(ANALYTICS_READY_EVENT, resume);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    resume();
    return () => {
      window.removeEventListener(ANALYTICS_READY_EVENT, resume);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, []);

  useEffect(() => {
    configureAttribution(__APP_VERSION__, import.meta.env.MODE, user?.id ?? null);
    getAttribution().setAccess({
      allowed: capabilitiesEnabled && accountAllowed && capabilities.data?.analyticsEnabled === true && !capabilities.isError && capabilities.data.supportedMajorVersions.includes(1),
      checking: isLoading || (capabilitiesEnabled && capabilities.isPending) || !!user?.id && preference.isFetching,
      userId: user?.id ?? null, guestAllowed: capabilities.data?.guestPlatforms.includes('web') === true,
    });
    // Pause during auth restoration/logout, including when consent is withdrawn mid-request.
    void syncAnalytics({
      apiKey: import.meta.env.VITE_POSTHOG_KEY,
      apiHost: import.meta.env.VITE_POSTHOG_HOST,
      enabled: !isLoading && capabilitiesEnabled && accountAllowed,
      suspended: isLoading || !!user?.id && preference.isFetching,
      userId: user?.id || null,
      pathname,
      routeKey: key,
      appVersion: __APP_VERSION__,
      environment: import.meta.env.MODE,
    });
  }, [user?.id, isLoading, pathname, key, consentVersion, consent, capabilitiesEnabled, accountAllowed, preference.isFetching, capabilities.data, capabilities.isError, capabilities.isPending]);

  return null;
}
