import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OwnerShopProfile } from '../../api/owner';
import { ApiRequestError } from '../../api/core/types';
import { proposeOwnerEditorial, readOwnerEditorialProposal, type OwnerEditorialChange, type OwnerEditorialState, type OwnerShopTag } from '../../api/ownerCatalogMenu';
import { COFFEE_WAVE_OPTIONS, coffeeWaveFromSelect, coffeeWaveLabel, parseCoffeeWave } from '../../constants/coffeeWave';
import { catalogTagLabel } from '../../constants/shopCatalog';
import { getErrorMessage } from '../../utils/errors';
import { CatalogTagChips } from '../shops/catalogControls';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { NativeSelect } from '../ui/NativeSelect';

const same = (left: OwnerEditorialState, right: OwnerEditorialState) =>
  left.coffeeWave === right.coffeeWave && left.tagIds.length === right.tagIds.length && left.tagIds.every(id => right.tagIds.includes(id));

export function OwnerEditorialPanel({ userId, shop, tags, active, onDirtyChange }: {
  userId: string; shop: OwnerShopProfile; tags: OwnerShopTag[] | undefined;
  active: boolean; onDirtyChange: (dirty: boolean) => void;
}) {
  const qc = useQueryClient();
  const key = ['owner', userId, 'editorial-proposal', shop.id] as const;
  const query = useQuery({ queryKey: key, queryFn: ({ signal }) => readOwnerEditorialProposal(shop.publicSlug!, signal),
    enabled: active && Boolean(shop.publicSlug), retry: false });
  const editorial = tags?.filter(tag => tag.policy === 'Editorial') ?? [];
  const selected = (tag: OwnerShopTag) => shop.tagIds?.includes(tag.id) || shop.tagSlugs?.includes(tag.slug) ||
    shop.tags?.some(item => item.id === tag.id || item.slug === tag.slug);
  const published: OwnerEditorialState = {
    coffeeWave: parseCoffeeWave(shop.coffeeWave),
    tagIds: editorial.filter(selected).map(tag => tag.id),
  };
  const proposal = query.data;
  const pending = proposal?.status === 'Pending' || proposal?.status === 0;
  const approved = proposal?.status === 'Approved' || proposal?.status === 1;
  const review = proposal?.payload?.ownerEditorial;
  const requested = review?.proposed;
  // An older request may still mention tags now edited directly. Compare, but never resubmit those IDs.
  const reviewedIds = new Set([...(review?.baseline?.tagIds ?? []), ...(requested?.tagIds ?? [])]);
  const liveReview = { ...published, tagIds: tags?.filter(tag =>
    (tag.policy === 'Editorial' || reviewedIds.has(tag.id)) && selected(tag)).map(tag => tag.id) ?? [] };
  const mismatch = Boolean(tags && requested && !same(liveReview, requested));
  const rejected = proposal?.status === 'Rejected' || proposal?.status === 2;
  const [draft, setDraft] = useState<OwnerEditorialChange>();
  const proposed = draft?.proposed ?? published;
  const dirty = Boolean(draft && !same(draft.baseline, draft.proposed));
  useEffect(() => { onDirtyChange(dirty); return () => onDirtyChange(false); }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (approved) void qc.invalidateQueries({ queryKey: ['owner', userId, 'shop', shop.id] });
  }, [approved, proposal?.id, qc, userId, shop.id]);

  const save = useMutation({
    mutationFn: (change: OwnerEditorialChange) => proposeOwnerEditorial(shop.id, change),
    onSuccess: data => { qc.setQueryData(key, data); setDraft(undefined); },
  });
  const conflict = save.error instanceof ApiRequestError && save.error.status === 409;
  const disabled = pending || save.isPending || !tags || !shop.publicSlug || query.isPending || query.isError || conflict;
  const update = (patch: Partial<OwnerEditorialState>) => setDraft(old => ({
    baseline: old?.baseline ?? published, proposed: { ...(old?.proposed ?? published), ...patch },
  }));
  const labelTags = (ids: string[]) => ids.map(id => {
    const tag = tags?.find(option => option.id === id);
    return tag ? catalogTagLabel(tag.slug, tag.name) : 'Недоступный тег';
  }).join(', ') || 'Нет тегов';

  const compare = pending || (approved && mismatch);
  return <div className="min-w-0 space-y-3 border-t border-border-light pt-4 dark:border-border-dark lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
    <div>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        {pending ? <span className="text-sm font-medium">Кофейная волна</span>
          : <label htmlFor="owner-wave" className="text-sm font-medium">Кофейная волна</label>}
        {pending && <Badge variant="pending">На модерации</Badge>}
        {approved && <Badge variant="approved">{mismatch ? 'Одобрено · карточка отличается' : 'Одобрено'}</Badge>}
        {rejected && <Badge variant="rejected">Отклонено</Badge>}
        {!proposal && !query.isError && <Badge>После проверки</Badge>}
      </div>
      {!pending && <div className="max-w-sm">
        <NativeSelect id="owner-wave" className="h-11" disabled={disabled}
          value={proposed.coffeeWave ?? ''} onChange={event => update({ coffeeWave: coffeeWaveFromSelect(event.target.value) })}>
          <option value="">Не указана</option>
          {COFFEE_WAVE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </NativeSelect>
      </div>}
    </div>
    {compare && <div className="space-y-1 text-sm" role="status">
      <p>На карточке: {coffeeWaveLabel(published.coffeeWave)} · {labelTags(liveReview.tagIds)}</p>
      {requested && <p>Запрошено: {coffeeWaveLabel(requested.coffeeWave)} · {labelTags(requested.tagIds)}</p>}
    </div>}
    {rejected && proposal?.rejectionReason && <p className="text-sm">Причина: {proposal.rejectionReason}</p>}
    {query.isError && <p role="alert" className="text-sm text-text-muted">Не удалось проверить статус модерации.</p>}
    {!pending && <>
      {!!editorial.length && <fieldset className="min-w-0">
        <legend className="mb-1.5 text-sm font-medium">Редакционные теги</legend>
        <CatalogTagChips disabled={disabled}
          options={editorial.map(tag => ({ slug: tag.slug, label: catalogTagLabel(tag.slug, tag.name) }))}
          value={editorial.filter(tag => proposed.tagIds.includes(tag.id)).map(tag => tag.slug)}
          onChange={slugs => update({ tagIds: editorial.filter(tag => slugs.includes(tag.slug)).map(tag => tag.id) })} />
      </fieldset>}
      {save.isError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">
        {conflict ? 'Карточка уже изменилась. Обновите страницу, чтобы проверить актуальные данные.' : getErrorMessage(save.error, 'Не удалось отправить изменения')}
      </p>}
      {dirty && <Button type="button" variant="secondary" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={disabled} loading={save.isPending}
        onClick={() => { if (draft) save.mutate(draft); }}>Отправить на модерацию</Button>}
    </>}
  </div>;
}
