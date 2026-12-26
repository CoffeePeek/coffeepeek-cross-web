import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { X } from '../Icon';
import { useTheme } from '../../contexts/ThemeContext';
import { brand, getThemeColors, light } from '../../design-system';
import { APP_DOWNLOAD_URL } from '../../utils/appDownload';
import AppDownloadOptions from './AppDownloadOptions';

interface AppDownloadDialogProps {
  open: boolean;
  onClose: () => void;
  placement?: string;
}

export default function AppDownloadDialog({ open, onClose, placement }: AppDownloadDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { theme } = useTheme();
  const c = getThemeColors(theme);

  useEffect(() => {
    if (!open || !dialog.current) return;
    const element = dialog.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      if (element.open) element.close();
      document.body.style.overflow = overflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(<dialog ref={dialog} id="app-download-dialog" aria-labelledby="app-download-dialog-title"
    aria-describedby="app-download-dialog-description" onCancel={event => { event.preventDefault(); onClose(); }}
    onClose={event => { if (!event.currentTarget.open) onClose(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
    }}
    className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[420px] overflow-y-auto rounded-[28px] border p-0 shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    style={{ background: c.card, color: c.textPrimary, borderColor: c.border }}>
    <div className="relative px-5 pb-6 pt-7 sm:px-7 sm:pb-7">
      <button type="button" aria-label="Закрыть окно приложения" onClick={onClose}
        className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full p-0 transition-colors hover:bg-stone-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        style={{ color: c.textSecondary }}><X size={22} className="shrink-0" /></button>
      <div className="text-center">
        <p className="text-xs font-bold uppercase tracking-[.14em]" style={{ color: brand.primary }}>CoffeePeek</p>
        <h2 id="app-download-dialog-title" className="mt-3 px-5 font-display text-2xl font-extrabold tracking-tight">Кофе всегда рядом</h2>
        <p id="app-download-dialog-description" className="mx-auto mt-3 max-w-[290px] text-sm leading-relaxed" style={{ color: c.textSecondary }}>Сканируй QR-код или выбери удобный способ установки.</p>
        <div className="mx-auto my-6 w-fit rounded-[20px] border p-4" style={{ background: light.surface, borderColor: c.border }}>
          <QRCodeSVG value={APP_DOWNLOAD_URL} size={176} level="M" title="Скачать приложение CoffeePeek" />
        </div>
      </div>
      <AppDownloadOptions layout="dialog" placement={placement} />
    </div>
  </dialog>, document.body);
}
