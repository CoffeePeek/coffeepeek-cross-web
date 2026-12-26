import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppleLogo, GooglePlayLogo } from '@phosphor-icons/react';
import { useMobileAppDownloads } from '../../hooks/queries/useMobileAppDownloads';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { APP_DOWNLOAD_PATH, getDownloadStores, type DownloadStore } from '../../utils/appDownload';

const stores = {
  ios: { Icon: AppleLogo, label: 'Скачать в App Store' },
  android: { Icon: GooglePlayLogo, label: 'Скачать в Google Play' },
};

/**
 * One button for every device: /download/auto opens the right store on a phone and
 * shows the QR code everywhere else. The icons name the stores once they are known.
 */
export default function AppDownloadButton({ className }: { className?: string }) {
  const { data } = useMobileAppDownloads();
  const [available, setAvailable] = useState<DownloadStore[]>([]);

  // After mount, so the prerendered HTML and the first client render match.
  useEffect(() => setAvailable(data ? getDownloadStores(data, navigator) : []), [data]);

  return <Link to={APP_DOWNLOAD_PATH} className={className} aria-label={available.length === 1 ? stores[available[0]].label : 'Скачать приложение'}
    onClick={() => captureAnalyticsEvent('app_download_clicked', { channel: 'auto' })}>
    скачать{available.map(store => { const { Icon } = stores[store]; return <Icon key={store} size={22} weight="fill" aria-hidden="true" />; })}
  </Link>;
}
