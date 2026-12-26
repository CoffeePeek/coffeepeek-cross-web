import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LEGAL_ROUTES } from '../constants/legalRoutes';
import {
  ANALYTICS_CONSENT_EVENT,
  ANALYTICS_CONSENT_KEY,
  getAnalyticsConsent,
  setAnalyticsConsent,
} from '../lib/analyticsConsent';

const CookieBanner: React.FC = () => {
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    const syncConsent = () => setShowBanner(getAnalyticsConsent() === null);
    const onStorage = (event: StorageEvent) => {
      if (event.key === ANALYTICS_CONSENT_KEY || event.key === null) syncConsent();
    };
    syncConsent();
    window.addEventListener(ANALYTICS_CONSENT_EVENT, syncConsent);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, syncConsent);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const handleAccept = () => {
    setAnalyticsConsent('accepted');
    setShowBanner(false);
  };

  const handleDecline = () => {
    setAnalyticsConsent('declined');
    setShowBanner(false);
  };

  if (!showBanner) return null;

  const buttonClass = 'site-button is-quiet flex-1 !bg-background';

  return (
    <section
      aria-label="Использование данных"
      className="fixed bottom-[calc(16px+env(safe-area-inset-bottom))] left-4 right-4 z-[1250] max-h-[calc(100dvh-96px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto rounded-card border p-5 shadow-xl lg:bottom-6 lg:left-6 lg:right-auto lg:w-[380px] border-border bg-surface text-white"
    >
      <p className="text-callout leading-relaxed text-text-secondary">
        <strong className="text-white">Использование данных. </strong>
        Сохраняем настройки и согласие в браузере. С вашего согласия PostHog собирает
        данные о посещениях и действиях на сайте, чтобы улучшать coffeepeek.
        Отказ не влияет на работу сайта. Изменить выбор можно в{' '}
        <Link
          to={LEGAL_ROUTES.privacy}
          className="underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent text-white"
        >
          политике конфиденциальности
        </Link>
        .
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={handleDecline} className={buttonClass}>Отклонить</button>
        <button type="button" onClick={handleAccept} className={buttonClass}>Принять</button>
      </div>
    </section>
  );
};

export default CookieBanner;
