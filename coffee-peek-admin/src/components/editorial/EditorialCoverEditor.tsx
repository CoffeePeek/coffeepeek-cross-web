import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { httpClient } from '../../api/core/httpClient';
import {
  uploadEditorialCover,
  type EditorialCover,
  type EditorialCoverUpload,
  type EditorialCrop,
} from '../../api/editorialCollections';
import {
  calculateEditorialCrop,
  normalizeEditorialSource,
  renderEditorialCrop,
  type EditorialSource,
} from '../../utils/editorialCover';
import { getErrorMessage } from '../../utils/errors';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '../ui/Dialog';
import { EditorialCoverImage } from './EditorialCoverImage';
import { EditorialCropper } from './EditorialCropper';

export interface PendingEditorialCover {
  upload: EditorialCoverUpload;
  preview: Blob;
}
interface Props {
  collectionId?: string;
  cover?: EditorialCover | null;
  localUrl?: string;
  disabled?: boolean;
  onChange: (value: PendingEditorialCover | null) => void;
  onBusyChange: (busy: boolean) => void;
}
export function EditorialCoverEditor({
  collectionId,
  cover,
  localUrl,
  disabled,
  onChange,
  onBusyChange,
}: Props) {
  const [source, setSource] = useState<EditorialSource>();
  const [sourceUrl, setSourceUrl] = useState<string>();
  const [crop, setCrop] = useState<EditorialCrop>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const mounted = useRef(true);
  const appliedSource = useRef<{ source: EditorialSource; crop: EditorialCrop } | undefined>(undefined);
  const uploadOperation = useRef<{ file: File; signature: string; id: string } | undefined>(undefined);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!source) {
      setSourceUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(source.file);
    setSourceUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [source]);
  function updateBusy(value: boolean) {
    setBusy(value);
    onBusyChange(value);
  }
  async function prepare(blob: Blob) {
    setError('');
    updateBusy(true);
    try {
      const normalized = await normalizeEditorialSource(blob);
      if (mounted.current) {
        setSource(normalized);
        setCrop(calculateEditorialCrop(normalized.width, normalized.height));
      }
    } catch (reason) {
      if (mounted.current) setError(getErrorMessage(reason, 'Не удалось открыть фото'));
    } finally {
      if (mounted.current) updateBusy(false);
    }
  }
  async function recrop() {
    if (localUrl && appliedSource.current) {
      setSource(appliedSource.current.source);
      setCrop(appliedSource.current.crop);
      return;
    }
    if (!cover?.sourceUrl) return;
    controller.current = new AbortController();
    setError('');
    updateBusy(true);
    try {
      await prepare(await httpClient.getBlob(cover.sourceUrl, controller.current.signal));
    } catch (reason) {
      if (mounted.current) setError(getErrorMessage(reason, 'Не удалось загрузить исходное фото'));
    } finally {
      if (mounted.current) updateBusy(false);
    }
  }
  async function apply() {
    if (!source || !crop || !collectionId || crop.width <= 0 || crop.height <= 0) return;
    setError('');
    updateBusy(true);
    controller.current = new AbortController();
    try {
      const preview = await renderEditorialCrop(source, crop);
      const signature = JSON.stringify(crop);
      if (uploadOperation.current?.file !== source.file || uploadOperation.current?.signature !== signature) {
        uploadOperation.current = { file: source.file, signature, id: crypto.randomUUID() };
      }
      const upload = await uploadEditorialCover(
        collectionId,
        source.file,
        crop,
        uploadOperation.current.id,
        controller.current.signal,
      );
      if (mounted.current) {
        appliedSource.current = { source, crop };
        onChange({ upload, preview });
        setSource(undefined);
      }
    } catch (reason) {
      if (mounted.current) setError(getErrorMessage(reason, 'Не удалось загрузить обложку'));
    } finally {
      if (mounted.current) updateBusy(false);
    }
  }
  return (
    <Card className="space-y-3 p-5">
      <h2 className="font-display text-lg font-semibold">Обложка</h2>
      <div className="max-w-sm overflow-hidden rounded-lg">
        <EditorialCoverImage url={cover?.url} localUrl={localUrl} />
      </div>
      <p className="text-sm text-text-muted dark:text-stone-400">
        Кадр 3:2. Исходное фото сохраняется, чтобы изменить кадрирование позже.
      </p>
      {!collectionId && (
        <p className="text-sm">Сначала сохраните черновик с названием, затем добавьте обложку.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={disabled || busy || !collectionId}
          onClick={() => fileInput.current?.click()}
        >
          Выбрать фото
        </Button>
        <input
          ref={fileInput}
          className="sr-only"
          tabIndex={-1}
          aria-label="Файл обложки"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={disabled || busy || !collectionId}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void prepare(file);
          }}
        />
        {(cover?.sourceUrl || (localUrl && appliedSource.current)) && (
          <Button variant="secondary" disabled={disabled || busy} onClick={() => void recrop()}>
            Изменить кадрирование
          </Button>
        )}
        {(cover || localUrl) && (
          <Button variant="ghost" disabled={disabled || busy} onClick={() => onChange(null)}>
            Убрать обложку
          </Button>
        )}
      </div>
      {busy && (
        <p role="status" className="text-sm">
          Подготовка обложки…
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <Dialog
        open={!!source}
        onOpenChange={(open) => {
          if (!open && !busy) setSource(undefined);
        }}
      >
        <DialogContent
          className="flex h-[min(90dvh,820px)] w-[calc(100%-1rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100%-2rem)]"
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <div className="shrink-0 border-b border-border-light p-4 pr-14 dark:border-border-dark sm:px-6 sm:pr-14">
            <DialogTitle>Кадрирование обложки</DialogTitle>
            <DialogDescription className="mt-1">
              Перемещайте рамку и тяните за углы. В обложку попадёт выделенная область 3:2.
            </DialogDescription>
          </div>
          {source && sourceUrl && crop && <EditorialCropper source={source} url={sourceUrl} crop={crop} disabled={busy} onChange={setCrop} />}
          {error && (
            <p role="alert" className="shrink-0 px-4 py-2 text-sm text-red-700 dark:text-red-300 sm:px-6">
              {error}
            </p>
          )}
          <DialogFooter className="shrink-0 flex-row items-center gap-2 border-t border-border-light px-4 py-3 dark:border-border-dark sm:px-6">
            <Button variant="ghost" className="mr-auto h-11 min-w-11 px-2 sm:px-3" disabled={busy} aria-label="Сбросить рамку"
              onClick={() => source && setCrop(calculateEditorialCrop(source.width, source.height))}>
              <RotateCcw size={16} aria-hidden /><span className="hidden sm:inline">Сбросить рамку</span>
            </Button>
            <Button variant="secondary" className="min-h-11" disabled={busy} onClick={() => setSource(undefined)}>
              Отмена
            </Button>
            <Button className="min-h-11" loading={busy} disabled={!sourceUrl || !crop || crop.width <= 0 || crop.height <= 0} onClick={() => void apply()}>
              Применить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
