import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ShareNetwork, X } from '@phosphor-icons/react';
import { prepareShareUrl, shareCompleted } from '../lib/attribution';
import { useToast } from '../contexts/ToastContext';
import { checkInPath } from '../hooks/useOpenCheckIn';

/** Public web exposes sharing only; moderation and account actions stay in the app. */
export default function ReportCheckInButton({ checkInId, canShare = true }: {
  checkInId: string;
  authorId?: string | null;
  authorName?: string;
  canShare?: boolean;
  actions?: (close: () => void) => ReactNode;
}) {
  const { showToast } = useToast();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [shareUrl, setShareUrl] = useState('');
  useEffect(() => {
    if (!shareUrl || !dialog.current) return;
    dialog.current.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.current?.close();
      document.body.style.overflow = overflow;
      trigger.current?.focus();
    };
  }, [shareUrl]);
  const close = () => setShareUrl('');
  const share = async () => {
    const url = await prepareShareUrl(checkInPath(checkInId), 'check_in');
    if (navigator.share) {
      try { await navigator.share({ title: 'Публикация в coffeepeek', url }); shareCompleted('check_in', 'system_share'); return; }
      catch (error) { if ((error as { name?: string })?.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); shareCompleted('check_in', 'clipboard'); showToast('Ссылка на публикацию скопирована', 'success'); }
    catch { setShareUrl(url); }
  };
  if (!canShare) return null;
  return <div data-card-control className={`shrink-0 text-callout text-text`}>
    <button ref={trigger} type="button" aria-label="Поделиться публикацией" className={`flex h-11 w-11 items-center justify-center rounded-full p-0 text-text-secondary hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent`} onClick={() => void share()}><ShareNetwork size={22} /></button>
    {shareUrl && createPortal(<dialog ref={dialog} aria-labelledby={`${id}-title`} onCancel={close} onClick={event => { if (event.target === event.currentTarget) close(); }} className={`fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-[460px] rounded-card border p-6 backdrop:bg-black/55 bg-surface text-text border-border`}>
      <div className="mb-3 flex items-center justify-between gap-3"><h2 id={`${id}-title`} className="text-title3">Ссылка на публикацию</h2><button type="button" aria-label="Закрыть" onClick={close} className="flex h-11 w-11 items-center justify-center rounded-full"><X size={22} /></button></div>
      <p className={`mb-4 text-callout text-text-secondary`}>Скопируйте ссылку, чтобы поделиться публикацией.</p>
      <input aria-label="Ссылка на публикацию" autoFocus readOnly value={shareUrl} onFocus={event => event.currentTarget.select()} className={`min-h-11 w-full rounded-full border px-4 text-callout bg-background border-border`} />
    </dialog>, document.body)}
  </div>;
}
