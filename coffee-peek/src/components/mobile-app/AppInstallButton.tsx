import { Suspense, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { mobileAppDownloadsQuery } from '../../hooks/queries/useMobileAppDownloads';
import { useFeatureExposure } from '../../hooks/useFeatureExposure';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { attributedDownloadPath } from '../../lib/attribution';
import { getAutoDownloadPath } from '../../utils/appDownload';
import { lazyWithRetry } from '../../utils/lazyWithRetry';

const AppDownloadDialog = lazyWithRetry(() => import('./AppDownloadDialog'));

interface AppInstallButtonProps {
  placement: 'shop_detail' | 'shop_check_ins' | 'login' | 'check_in_qr';
  className?: string;
  children: ReactNode;
}

/** A phone goes straight to its store with the visit's attribution; any other device sees the QR code and all channels. */
export default function AppInstallButton({ placement, className, children }: AppInstallButtonProps) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const ref = useFeatureExposure<HTMLButtonElement>('app_download', placement);

  const install = async () => {
    if (pending) return;
    setPending(true);
    try {
      const downloads = await queryClient.fetchQuery(mobileAppDownloadsQuery).catch(() => null);
      const path = downloads && getAutoDownloadPath(downloads, navigator);
      if (!path) { setOpen(true); return; }
      const ios = path === '/download/ios';
      captureAnalyticsEvent('app_download_clicked', { channel: ios ? 'app-store' : 'google-play', placement });
      window.location.assign(await attributedDownloadPath(ios ? 'app_store' : 'google_play', path));
    } finally {
      setPending(false);
    }
  };

  return <>
    <button type="button" ref={ref} className={className} aria-busy={pending || undefined} onClick={() => void install()}>{children}</button>
    {open && <Suspense fallback={null}><AppDownloadDialog open={open} placement={placement} onClose={() => setOpen(false)} /></Suspense>}
  </>;
}
