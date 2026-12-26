import { Suspense, useEffect, useState } from 'react';
import Button from '../Button';
import { lazyWithRetry } from '../../utils/lazyWithRetry';

const AppDownloadDialog = lazyWithRetry(() => import('./AppDownloadDialog'));

export default function AppDownloadTrigger({ resetKey }: { resetKey?: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [resetKey]);

  return <>
    <Button className="min-h-11 shrink-0 !rounded-full px-5 shadow-none" aria-haspopup="dialog"
      aria-controls="app-download-dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      Приложение
    </Button>
    {open && <Suspense fallback={null}><AppDownloadDialog open={open} onClose={() => setOpen(false)} /></Suspense>}
  </>;
}
