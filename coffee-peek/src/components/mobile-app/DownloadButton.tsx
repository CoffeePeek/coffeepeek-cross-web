import React from 'react';
import { DownloadSimple } from '@phosphor-icons/react';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { attributedDownloadPath } from '../../lib/attribution';

interface DownloadButtonProps {
  channel: string;
  href: string;
  label: string;
  disabled?: boolean;
  compact?: boolean;
  placement?: string;
  className?: string;
}

const DownloadButton: React.FC<DownloadButtonProps> = ({ channel, href, label, disabled = false, compact = false, placement, className = '' }) => {
  const frameClasses = `inline-flex h-12 ${channel === 'app-store' ? 'w-[144px]' : 'w-[162px]'} shrink-0 items-center justify-center overflow-hidden rounded-badge ${channel === 'apk' ? 'border border-[#A6A6A6]' : ''} bg-black text-white`;
  const artwork = channel === 'google-play' ? (
    <img src="/images/stores/google-play.png" alt="" className="h-auto w-[114.815%] max-w-none shrink-0" />
  ) : channel === 'app-store' ? (
    <img src="/images/stores/app-store.svg" alt="" className="h-full w-full object-contain" />
  ) : (
    <><DownloadSimple size={26} aria-hidden /><span className="ml-2 text-left font-body"><span className="block text-small leading-3">Скачать для Android</span><span className="block text-title3 font-semibold leading-6">APK-файл</span></span></>
  );

  return <a
    href={disabled ? undefined : href}
    rel={!disabled && href.startsWith('/download/') ? 'nofollow' : undefined}
    role={disabled ? 'link' : undefined}
    aria-disabled={disabled || undefined}
    onClick={event => {
      if (disabled) return;
      captureAnalyticsEvent('app_download_clicked', { channel, ...(placement ? { placement } : {}) });
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const installChannel = channel === 'google-play' ? 'google_play' : channel === 'app-store' ? 'app_store' : 'apk';
      void attributedDownloadPath(installChannel, href).then(path => window.location.assign(path));
    }}
    aria-label={label}
    className={`${compact ? 'download-button--compact relative inline-flex h-11 shrink-0 items-center justify-center' : frameClasses} transition-opacity ${disabled ? 'opacity-50' : 'hover:opacity-80'} focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent ${className}`}
    style={{ color: '#fff', ...(compact ? { width: `calc(${channel === 'app-store' ? 144 : 162}px * var(--download-badge-scale, .75))` } : {}) }}
  >
    {compact ? <span aria-hidden="true" className={`download-button__badge ${frameClasses}`}
      style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%) scale(var(--download-badge-scale, .75))' }}>{artwork}</span> : artwork}
  </a>;
};

export default DownloadButton;
