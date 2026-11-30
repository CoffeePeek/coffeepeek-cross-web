import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { getCatalogCities } from '../api/catalogs';
import {
  commandEditorialCollection,
  getEditorialCollection,
  saveEditorialCollection,
  type EditorialEditor,
} from '../api/editorialCollections';
import { ApiRequestError } from '../api/core/types';
import {
  editorialDraftFromForm,
  editorialFormFromRevision,
  editorialFormSchema,
  editorialOperationId,
  editorialPublishErrors,
  editorialPublishTarget,
  type EditorialPublishTarget,
  editorialStatusLabels,
  emptyEditorialForm,
  type EditorialFormValues,
} from '../utils/editorialCollections';
import { getErrorMessage } from '../utils/errors';
import { useUnsavedCoffee } from '../hooks/useUnsavedCoffee';
import { useToast } from '../contexts/ToastContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/Dialog';
import { LoadError } from '../components/ui/LoadError';
import { EditorialMetadataFields } from '../components/editorial/EditorialMetadataFields';
import { EditorialShopPicker } from '../components/editorial/EditorialShopPicker';
import {
  EditorialCoverEditor,
  type PendingEditorialCover,
} from '../components/editorial/EditorialCoverEditor';
import { EditorialPreview } from '../components/editorial/EditorialPreview';
import { EditorialHistory } from '../components/editorial/EditorialHistory';

export function EditorialCollectionEditorPage() {
  const { id } = useParams<{ id: string }>();
  return <EditorialEditor key={id || 'new'} id={id} />;
}
function EditorialEditor({ id }: { id?: string }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { showToast } = useToast();
  const form = useForm<EditorialFormValues>({
    resolver: zodResolver(editorialFormSchema),
    defaultValues: emptyEditorialForm(),
  });
  const {
    reset,
    formState: { isDirty },
  } = form;
  const values = form.watch();
  const [model, setModel] = useState<EditorialEditor>();
  const [pendingCover, setPendingCover] = useState<PendingEditorialCover>();
  const [removeCover, setRemoveCover] = useState(false);
  const [localCoverUrl, setLocalCoverUrl] = useState<string>();
  const [coverBusy, setCoverBusy] = useState(false);
  const [conflict, setConflict] = useState<EditorialEditor>();
  const [showLatest, setShowLatest] = useState(false);
  const [reloadConfirm, setReloadConfirm] = useState(false);
  const [publication, setPublication] = useState<EditorialPublishTarget>();
  const [createdId, setCreatedId] = useState<string>();
  const saveOperation = useRef<{ signature: string; id: string } | undefined>(undefined);
  const commandOperation = useRef<{ signature: string; id: string } | undefined>(undefined);
  const dirty = isDirty || !!pendingCover || removeCover;
  useUnsavedCoffee(dirty || coverBusy);
  const query = useQuery({
    queryKey: ['editorial-editor', id],
    queryFn: ({ signal }) => getEditorialCollection(id!, signal),
    enabled: !!id,
  });
  const cities = useQuery({
    queryKey: ['catalog-cities'],
    queryFn: async () => (await getCatalogCities()).data,
    staleTime: 300_000,
  });
  useEffect(() => {
    if (!pendingCover) {
      setLocalCoverUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(pendingCover.preview);
    setLocalCoverUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingCover]);
  useEffect(() => {
    const incoming = query.data;
    if (!incoming || incoming === model || (model && incoming.revision < model.revision)) return;
    if (model && dirty) {
      if (incoming.revision > model.revision) setConflict(incoming);
      else setModel(incoming); // Current shop projection may change without a collection edit.
      return;
    }
    setModel(incoming);
    reset(editorialFormFromRevision(incoming.draft));
  }, [query.data, model, dirty, reset]);
  useEffect(() => {
    if (createdId && !dirty) navigate(`/editorial-collections/${createdId}`, { replace: true });
  }, [createdId, dirty, navigate]);
  async function mutationError(error: unknown) {
    showToast(getErrorMessage(error, 'Не удалось сохранить изменения'), 'error');
    const isConflict =
      (error instanceof ApiRequestError && error.status === 409) ||
      (error as { errorCode?: string })?.errorCode === 'REVISION_CONFLICT';
    if (id && isConflict) {
      try {
        setConflict(await getEditorialCollection(id));
      } catch (reason) {
        showToast(getErrorMessage(reason, 'Не удалось загрузить актуальную версию'), 'error');
      }
    }
  }
  const save = useMutation({
    mutationFn: async (data: EditorialFormValues) => {
      const draft = editorialDraftFromForm(data, pendingCover?.upload, removeCover);
      saveOperation.current = editorialOperationId(
        saveOperation.current,
        JSON.stringify([model?.id, model?.revision, draft]),
      );
      return saveEditorialCollection(model?.id, draft, saveOperation.current.id, model?.revision);
    },
    onSuccess: (data) => {
      saveOperation.current = undefined;
      setModel(data);
      setConflict(undefined);
      setPendingCover(undefined);
      setRemoveCover(false);
      reset(editorialFormFromRevision(data.draft));
      client.setQueryData(['editorial-editor', data.id], data);
      void client.invalidateQueries({ queryKey: ['editorial-collections'] });
      showToast('Черновик сохранён. Публикация выполняется отдельно.', 'success');
      if (!id) setCreatedId(data.id);
    },
    onError: mutationError,
  });
  const command = useMutation({
    mutationFn: async (action: 'publish' | 'hide' | 'show') => {
      if (!model) throw new Error('Сначала сохраните черновик');
      if (action === 'publish' && !publication) throw new Error('Выберите сохранённую версию для публикации');
      const target =
        action === 'publish'
          ? publication!
          : { collectionId: model.id, expectedRevision: model.revision, revisionId: undefined };
      commandOperation.current = editorialOperationId(
        commandOperation.current,
        JSON.stringify([action, target]),
      );
      return commandEditorialCollection(
        target.collectionId,
        action,
        target.expectedRevision,
        commandOperation.current.id,
        target.revisionId,
      );
    },
    onSuccess: (data, action) => {
      commandOperation.current = undefined;
      setModel(data);
      setConflict(undefined);
      setPublication(undefined);
      client.setQueryData(['editorial-editor', data.id], data);
      void client.invalidateQueries({ queryKey: ['editorial-collections'] });
      showToast(
        action === 'hide'
          ? 'Подборка скрыта'
          : action === 'show'
            ? 'Показана последняя опубликованная версия'
            : 'Версия опубликована',
        'success',
      );
    },
    onError: mutationError,
  });
  const busy = save.isPending || command.isPending || coverBusy;
  const cover = removeCover ? null : model?.draft.cover;
  const publishErrors = editorialPublishErrors(values, !!(cover || pendingCover));
  function replaceWithLatest() {
    if (!conflict) return;
    setModel(conflict);
    reset(editorialFormFromRevision(conflict.draft));
    setPendingCover(undefined);
    setRemoveCover(false);
    client.setQueryData(['editorial-editor', conflict.id], conflict);
    setConflict(undefined);
    setReloadConfirm(false);
    setPublication(undefined);
    saveOperation.current = undefined;
    commandOperation.current = undefined;
  }
  function downloadLocalCopy() {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            baseRevision: model?.revision,
            draft: editorialDraftFromForm(values, pendingCover?.upload, removeCover),
          },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `coffeepeek-collection-${id || 'draft'}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }
  if (id && query.isPending)
    return (
      <p role="status" className="p-6">
        Загрузка подборки…
      </p>
    );
  if (id && query.isError && !model)
    return (
      <LoadError
        message={getErrorMessage(query.error, 'Не удалось загрузить подборку')}
        onRetry={() => void query.refetch()}
      />
    );
  return (
    <FormProvider {...form}>
      <form
        className="space-y-5"
        onSubmit={form.handleSubmit((data) => {
          if (!busy && !conflict) save.mutate(data);
        })}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/editorial-collections">← Подборки</Link>
            </Button>
            <h1 className="font-display text-2xl font-semibold">
              {model ? 'Редактировать подборку' : 'Новая подборка'}
            </h1>
            <div className="flex flex-wrap gap-2">
              {model && (
                <Badge
                  variant={
                    model.status === 'Published'
                      ? 'approved'
                      : model.status === 'Draft'
                        ? 'pending'
                        : 'default'
                  }
                >
                  {editorialStatusLabels[model.status]}
                </Badge>
              )}
              {dirty && <Badge variant="pending">Несохранённые изменения</Badge>}
              {model?.hasUnpublishedChanges && <Badge variant="info">Есть неопубликованные правки</Badge>}
            </div>
          </div>
          <Button
            type="submit"
            loading={save.isPending}
            disabled={busy || !!conflict || (model != null && !dirty)}
          >
            Сохранить черновик
          </Button>
        </div>
        {model && (
          <Card className="space-y-1 p-4 text-sm">
            <p>
              Рабочая версия №{model.draft.number}.{' '}
              {model.published
                ? `Для пользователей выбрана версия №${model.published.number}.`
                : 'Публикации пока нет.'}
            </p>
            <p className="text-text-muted dark:text-stone-400">
              {model.status === 'Hidden'
                ? 'Подборка скрыта. «Показать» вернёт прежнюю опубликованную версию.'
                : 'Сохранение черновика не меняет опубликованную версию.'}
            </p>
            <p className="break-all text-xs text-text-muted dark:text-stone-400">Публичный адрес: /picks/{model.slug}</p>
          </Card>
        )}
        {conflict && (
          <Card className="space-y-3 border-amber-400 p-4" role="alert">
            <h2 className="font-semibold">На сервере есть другая версия</h2>
            <p className="text-sm">
              Ваши правки сохранены в форме. Актуальная ревизия: {conflict.revision}; открытая:{' '}
              {model?.revision}. Сверьте изменения перед продолжением.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setShowLatest(true)}>
                Посмотреть актуальную
              </Button>
              <Button variant="secondary" onClick={downloadLocalCopy}>
                Скачать мои правки
              </Button>
              <Button onClick={() => setReloadConfirm(true)}>Загрузить актуальную в форму</Button>
            </div>
          </Card>
        )}
        {query.isError && model && (
          <LoadError
            message="Не удалось обновить состояние. Ваши правки остаются в форме."
            onRetry={() => void query.refetch()}
          />
        )}
        {cities.isError && (
          <LoadError message="Не удалось загрузить города" onRetry={() => void cities.refetch()} />
        )}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
          <div className="min-w-0 space-y-5">
            <EditorialMetadataFields cities={cities.data ?? []} disabled={busy} />
            <EditorialCoverEditor
              collectionId={model?.id}
              cover={cover}
              localUrl={localCoverUrl}
              disabled={busy || !!conflict}
              onBusyChange={setCoverBusy}
              onChange={(value) => {
                setPendingCover(value ?? undefined);
                setRemoveCover(value == null);
              }}
            />
            <EditorialShopPicker disabled={busy} />
          </div>
          <div className="min-w-0 space-y-5">
            <EditorialPreview
              form={values}
              cover={cover}
              localUrl={localCoverUrl}
              cities={cities.data ?? []}
              published={model?.published}
              status={model?.status}
            />
            <Card className="space-y-3 p-5">
              <h2 className="font-display text-lg font-semibold">Публикация</h2>
              {publishErrors.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-sm text-amber-800 dark:text-amber-300">
                  {publishErrors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              )}
              {dirty && (
                <p className="text-sm text-text-muted dark:text-stone-400">
                  Сначала сохраните черновик, затем опубликуйте выбранную версию.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={
                    !model ||
                    busy ||
                    dirty ||
                    !!conflict ||
                    publishErrors.length > 0 ||
                    (!model.hasUnpublishedChanges && model.status === 'Published')
                  }
                  onClick={() => {
                    if (model) {
                      command.reset();
                      setPublication(editorialPublishTarget(model));
                    }
                  }}
                >
                  {model?.status === 'Hidden'
                    ? 'Опубликовать и показать'
                    : model?.published
                      ? 'Опубликовать изменения'
                      : 'Опубликовать'}
                </Button>
                {model?.status === 'Published' && (
                  <Button
                    variant="secondary"
                    disabled={busy || !!conflict}
                    onClick={() => command.mutate('hide')}
                  >
                    Скрыть
                  </Button>
                )}
                {model?.status === 'Hidden' && (
                  <Button
                    variant="secondary"
                    disabled={busy || !!conflict}
                    onClick={() => command.mutate('show')}
                  >
                    Показать прежнюю версию
                  </Button>
                )}
              </div>
            </Card>
            {model && <EditorialHistory id={model.id} revision={model.revision} />}
          </div>
        </div>
        {save.isError && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {getErrorMessage(save.error, 'Не удалось сохранить черновик')}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            loading={save.isPending}
            disabled={busy || !!conflict || (model != null && !dirty)}
          >
            Сохранить черновик
          </Button>
          <Button variant="secondary" asChild>
            <Link to="/editorial-collections">К списку подборок</Link>
          </Button>
        </div>
      </form>
      <ConfirmDialog
        isOpen={!!publication}
        title="Опубликовать подборку?"
        message={`Пользователи увидят сохранённую рабочую версию №${publication?.number ?? ''}.`}
        confirmLabel={model?.status === 'Hidden' ? 'Опубликовать и показать' : 'Опубликовать'}
        error={command.isError ? getErrorMessage(command.error, 'Не удалось опубликовать') : undefined}
        onCancel={() => setPublication(undefined)}
        onConfirm={async () => {
          try {
            await command.mutateAsync('publish');
          } catch {
            /* Mutation error stays in the dialog and toast. */
          }
        }}
      />
      <ConfirmDialog
        isOpen={reloadConfirm}
        title="Загрузить актуальную версию?"
        message="Несохранённые изменения в форме будут заменены. Вы можете сначала скачать свои правки и сверить версии."
        confirmLabel="Загрузить актуальную"
        onCancel={() => setReloadConfirm(false)}
        onConfirm={replaceWithLatest}
      />
      <Dialog open={showLatest} onOpenChange={setShowLatest}>
        <DialogContent className="max-w-xl">
          <DialogTitle>Актуальная версия на сервере</DialogTitle>
          <DialogDescription>Ваша рабочая форма остаётся без изменений.</DialogDescription>
          {conflict && (
            <EditorialPreview
              draftMode="saved"
              form={editorialFormFromRevision(conflict.draft)}
              cover={conflict.draft.cover}
              cities={cities.data ?? []}
              published={conflict.published}
              status={conflict.status}
            />
          )}
        </DialogContent>
      </Dialog>
    </FormProvider>
  );
}
