import { Input } from '@/src/components/ui/Input';
import { ArrowDown, ArrowUp } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { PublishedShopPhoto } from '../api/admin';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { ConfirmDialog } from './ui/ConfirmDialog';

interface PhotoOrderEditorProps {
  photos: PublishedShopPhoto[];
  isSaving?: boolean;
  isUploading?: boolean;
  isDeleting?: boolean;
  onSave: (photoIds: string[]) => Promise<unknown>;
  onAddFiles?: (files: File[]) => Promise<unknown>;
  onDelete?: (photoIds: string[]) => Promise<unknown>;
  onDirtyChange?: (dirty: boolean) => void;
  compact?: boolean;
}

const sameOrder = (left: PublishedShopPhoto[], right: PublishedShopPhoto[]) =>
  left.length === right.length && left.every((photo, index) => photo.id === right[index]?.id);

export const PhotoOrderEditor: React.FC<PhotoOrderEditorProps> = ({
  photos,
  isSaving = false,
  isUploading = false,
  isDeleting = false,
  onSave,
  onAddFiles,
  onDelete,
  onDirtyChange,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [loadedPhotos, setLoadedPhotos] = useState(photos);
  const [orderedPhotos, setOrderedPhotos] = useState(photos);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Callers pass mutateAsync: keep rejections handled and show them inline (callers may also toast).
  const run = (action: () => Promise<unknown>, fallback: string) => {
    setError(null);
    return action().catch((err: unknown) => {
      setError((err as { message?: string } | null)?.message || fallback);
    });
  };

  useEffect(() => {
    // A card/owner refresh can return fresh photo objects without saving the
    // order being edited here. Reconcile records while keeping that draft.
    setOrderedPhotos(current => {
      if (sameOrder(current, loadedPhotos)) return photos;
      const incoming = new Map(photos.map(photo => [photo.id, photo]));
      const kept = current.flatMap(photo => incoming.has(photo.id) ? [incoming.get(photo.id)!] : []);
      const keptIds = new Set(kept.map(photo => photo.id));
      return [...kept, ...photos.filter(photo => !keptIds.has(photo.id))];
    });
    setLoadedPhotos(photos);
    setSelectedIds((current) => current.filter((id) => photos.some((photo) => photo.id === id)));
  }, [photos]);

  const move = (draggedPhotoId: string, targetPhotoId: string) => {
    setOrderedPhotos((current) => {
      const from = current.findIndex((photo) => photo.id === draggedPhotoId);
      const to = current.findIndex((photo) => photo.id === targetPhotoId);
      if (from < 0 || to < 0 || from === to) return current;
      const next = [...current];
      const [photo] = next.splice(from, 1);
      next.splice(to, 0, photo);
      return next;
    });
  };

  const dirty = !sameOrder(orderedPhotos, loadedPhotos);
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);
  const busy = isSaving || isUploading || isDeleting;

  const toggleSelected = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  return (
    <Card className={compact ? "p-4 sm:p-5" : "p-6"}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-text-main dark:text-white font-display">Галерея</h3>
          {!compact && <p className="mt-1 text-xs text-text-muted dark:text-stone-400 font-body">
            Первая фотография — обложка. Перетаскивайте карточки, чтобы изменить порядок.
          </p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {onAddFiles && (
            <>
              <Input
                ref={inputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (files.length) void run(() => onAddFiles(files), 'Не удалось добавить фото');
                }}
              />
              <Button
                variant="secondary"
                size="sm"
                loading={isUploading}
                disabled={busy && !isUploading}
                onClick={() => inputRef.current?.click()}
              >
                Добавить фото
              </Button>
            </>
          )}
          {onDelete && (
            <Button
              variant="danger"
              size="sm"
              loading={isDeleting}
              disabled={!selectedIds.length || busy}
              onClick={() => setConfirmDelete(true)}
            >
              Удалить выбранные
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            loading={isSaving}
            disabled={!dirty || !orderedPhotos.length || busy}
            onClick={() =>
              void run(() => onSave(orderedPhotos.map((photo) => photo.id)), 'Не удалось сохранить порядок')
            }
          >
            Сохранить порядок
          </Button>
        </div>
      </div>

      {error && <p className="mb-3 text-xs text-red-500 dark:text-red-400 font-body">{error}</p>}

      {!orderedPhotos.length ? (
        <p className="text-xs text-text-muted dark:text-stone-400 font-body">В галерее пока нет фотографий.</p>
      ) : (
        <ol className={compact ? "grid gap-3" : "grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3"}>
          {orderedPhotos.map((photo, index) => (
            <li
              key={photo.id}
              draggable={!busy}
              onDragStart={(event) => {
                setDraggedId(photo.id);
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', photo.id);
              }}
              onDragEnter={() => {
                if (draggedId && draggedId !== photo.id) setDragOverId(photo.id);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(event) => {
                event.preventDefault();
                const sourceId = draggedId ?? event.dataTransfer.getData('text/plain');
                if (sourceId) move(sourceId, photo.id);
                setDraggedId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggedId(null);
                setDragOverId(null);
              }}
              className={`flex min-w-0 cursor-grab items-center gap-3 rounded-xl border p-3 transition active:cursor-grabbing ${
                draggedId === photo.id
                  ? 'opacity-50 border-primary'
                  : dragOverId === photo.id
                    ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                    : 'border-border-light dark:border-border-dark'
              }`}
            >
              {onDelete && (
                <Input
                  type="checkbox"
                  checked={selectedIds.includes(photo.id)}
                  onChange={() => toggleSelected(photo.id)}
                  className="rounded border-border-light dark:border-border-dark"
                  aria-label={`Выбрать фото ${index + 1}`}
                />
              )}
              <img
                src={photo.fullUrl}
                alt={photo.fileName || `Фото ${index + 1}`}
                className={compact ? "size-14 shrink-0 rounded-lg object-cover sm:size-20" : "h-24 w-24 shrink-0 rounded-lg object-cover bg-gray-100 dark:bg-white/5 lg:h-28 lg:w-28"}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-text-main dark:text-white">#{index + 1}</span>
                  {index === 0 && (
                    <span className="rounded bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                      Обложка
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate text-xs text-text-muted dark:text-stone-400">
                  {photo.fileName || photo.storageKey}
                </p>
              </div>
              {compact && <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" disabled={busy || index === 0} title="Выше"
                  aria-label={`Переместить фото ${index + 1} выше`} onClick={() => move(photo.id, orderedPhotos[index - 1].id)}><ArrowUp className="size-4" aria-hidden="true" /></Button>
                <Button size="icon" variant="ghost" disabled={busy || index === orderedPhotos.length - 1} title="Ниже"
                  aria-label={`Переместить фото ${index + 1} ниже`} onClick={() => move(photo.id, orderedPhotos[index + 1].id)}><ArrowDown className="size-4" aria-hidden="true" /></Button>
              </div>}
              {!compact && <span
                aria-hidden="true"
                className="shrink-0 select-none text-xl leading-none text-text-muted"
                title="Перетащить"
              >
                ⠿
              </span>}
            </li>
          ))}
        </ol>
      )}

      {onDelete && (
        <ConfirmDialog
          isOpen={confirmDelete}
          title="Удалить выбранные фото?"
          message={`Будет удалено фотографий: ${selectedIds.length}. Это действие нельзя отменить.`}
          confirmLabel="Удалить"
          variant="danger"
          onConfirm={async () => {
            await run(() => onDelete(selectedIds), 'Не удалось удалить фото');
            setConfirmDelete(false);
          }}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </Card>
  );
};
