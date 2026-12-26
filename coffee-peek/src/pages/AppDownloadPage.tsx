import React, { useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Link } from 'react-router-dom';
import Header from '../components/Header';
import PageHead from '../components/PageHead';
import MobileAppDownload from '../components/mobile-app/MobileAppDownload';
import { useTheme } from '../contexts/ThemeContext';
import { getThemeColors, light } from '../design-system';
import { useMobileAppDownloads } from '../hooks/queries/useMobileAppDownloads';
import { usePageTitle } from '../hooks/usePageTitle';
import { APP_DOWNLOAD_URL, getAutoDownloadPath } from '../utils/appDownload';
import { attributedDownloadPath } from '../lib/attribution';

const AppDownloadPage: React.FC<{ autoRedirect?: boolean }> = ({ autoRedirect = true }) => {
  usePageTitle('Скачать приложение');
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const { data, isError } = useMobileAppDownloads();
  const redirectStarted = useRef(false);

  useEffect(() => {
    if (!autoRedirect || !data || isError || redirectStarted.current) return;
    const target = getAutoDownloadPath(data, navigator);
    if (!target) return;
    redirectStarted.current = true;
    const handoff = new URLSearchParams(window.location.search).get('handoff');
    if (handoff && /^[A-Za-z0-9_.%-]{1,4096}$/.test(handoff)) {
      window.location.replace(`${target}?${new URLSearchParams({ handoff })}`);
    } else {
      void attributedDownloadPath(target === '/download/ios' ? 'app_store' : 'google_play', target).then(path => window.location.replace(path));
    }
  }, [autoRedirect, data, isError]);

  return (
    <div className="min-h-screen" style={{ background: c.background, color: c.textPrimary }}>
      <Header />
      <main id="main-content" className="px-5 pb-10 pt-6 text-center sm:pt-12" aria-labelledby="app-download-title">
        <PageHead id="app-download-title" gear={['cup', 'chemex']} title="Хороший кофе. Всегда под рукой." lead="Выбери, как установить CoffeePeek." />
        <div className="mx-auto mb-4 mt-8 hidden w-fit rounded-[28px] p-5 sm:block" style={{ background: light.surface }}>
          <QRCodeSVG value={APP_DOWNLOAD_URL} size={192} title="Сканируй, чтобы скачать CoffeePeek" />
        </div>
        <p className="mx-auto mb-8 hidden max-w-sm text-base lowercase sm:block" style={{ color: c.textSecondary }}>Наведи камеру телефона на код, и откроется магазин приложений.</p>
        <MobileAppDownload variant="inline" className="mt-7 sm:mt-0" />
        <Link to="/" className="auth-link mt-8">На главную</Link>
      </main>
    </div>
  );
};

export default AppDownloadPage;
