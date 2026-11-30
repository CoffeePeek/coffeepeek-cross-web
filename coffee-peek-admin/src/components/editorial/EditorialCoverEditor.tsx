import { useEffect, useRef, useState } from 'react';
import { httpClient } from '../../api/core/httpClient';
import {
  uploadEditorialCover,
  type EditorialCover,
  type EditorialCoverUpload,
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
  const [zoom, setZoom] = useState(1);
  const [horizontal, setHorizontal] = useState(0.5);
  const [vertical, setVertical] = useState(0.5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const mounted = useRef(true);
  const appliedSource = useRef<EditorialSource | undefined>(undefined);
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
  const crop = source
    ? calculateEditorialCrop(source.width, source.height, zoom, horizontal, vertical)
    : undefined;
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
        setZoom(1);
        setHorizontal(0.5);
        setVertical(0.5);
      }
    } catch (reason) {
      if (mounted.current) setError(getErrorMessage(reason, 'Не удалось открыть фото'));
    } finally {
      if (mounted.current) updateBusy(false);
    }
  }
  async function recrop() {
    if (localUrl && appliedSource.current) {
      setSource(appliedSource.current);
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
    if (!source || !crop || !collectionId) return;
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
        appliedSource.current = source;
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
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <DialogTitle>Кадрирование обложки</DialogTitle>
          <DialogDescription>
            Выберите область для карточки. Оригинал останется доступен в редакторе.
          </DialogDescription>
          <div className="relative aspect-[3/2] overflow-hidden rounded-lg bg-stone-100">
            {sourceUrl && crop && (
              <img
                alt="Предпросмотр кадрирования"
                src={sourceUrl}
                className="absolute max-w-none"
                style={{
                  width: `${100 / crop.width}%`,
                  height: `${100 / crop.height}%`,
                  left: `${(-crop.x / crop.width) * 100}%`,
                  top: `${(-crop.y / crop.height) * 100}%`,
                }}
              />
            )}
          </div>
          <label className="grid gap-1 text-sm">
            Масштаб
            <input
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={zoom}
              disabled={busy}
              onChange={(event) => setZoom(Number(event.target.value))}
            />
          </label>
          <label className="grid gap-1 text-sm">
            По горизонтали
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={horizontal}
              disabled={busy}
              onChange={(event) => setHorizontal(Number(event.target.value))}
            />
          </label>
          <label className="grid gap-1 text-sm">
            По вертикали
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={vertical}
              disabled={busy}
              onChange={(event) => setVertical(Number(event.target.value))}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="secondary" disabled={busy} onClick={() => setSource(undefined)}>
              Отмена
            </Button>
            <Button loading={busy} onClick={() => void apply()}>
              Применить кадрирование
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
