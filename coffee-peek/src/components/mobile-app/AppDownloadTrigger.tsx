import { Suspense, useEffect, useState } from 'react';
import { lazyWithRetry } from '../../utils/lazyWithRetry';

const AppDownloadDialog = lazyWithRetry(() => import('./AppDownloadDialog'));

export default function AppDownloadTrigger({ resetKey, className }: { resetKey?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [resetKey]);

  return <>
    <button type="button" className={className} aria-haspopup="dialog"
      aria-controls="app-download-dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      скачать
    </button>
    {open && <Suspense fallback={null}><AppDownloadDialog open={open} onClose={() => setOpen(false)} /></Suspense>}
  </>;
}
