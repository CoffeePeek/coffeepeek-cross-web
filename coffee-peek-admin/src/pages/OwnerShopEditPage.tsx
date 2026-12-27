import { lazy, Suspense, useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { attachOwnerShopPhotos, deleteOwnerShopPhotos, getOwnerShopById, reorderOwnerShopPhotos,
  updateOwnerShop, type OwnerShopProfile, type UpdateOwnerShopRequest } from '../api/owner';
import { uploadShopPhotoFiles } from '../api/photos';
import { ApiRequestError } from '../api/core/types';
import { useToast } from '../contexts/ToastContext';
import { useUser } from '../contexts/UserContext';
import { readOwnerCatalogs } from '../api/ownerCatalogMenu';
import { OwnerEditorialPanel } from '../components/owner/OwnerEditorialPanel';
import { PriceRangePicker } from '../components/PriceRangePicker';
import { CatalogTagChips } from '../components/shops/catalogControls';
import { catalogTagLabel } from '../constants/shopCatalog';
import { PhotoOrderEditor } from '../components/PhotoOrderEditor';
import { ScheduleEditor, getDefaultSchedules } from '../components/moderation/ScheduleEditor';
import { CatalogMultiSelect } from '../components/moderation/CatalogMultiSelect';
import { OwnerWorkspace, ownerSectionFromUrl, ownerSectionPath, type OwnerSection } from '../components/owner/OwnerWorkspace';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Input } from '../components/ui/Input';
import { LoadError } from '../components/ui/LoadError';
import { NativeSelect } from '../components/ui/NativeSelect';
import { Textarea } from '../components/ui/Textarea';
import { getErrorMessage } from '../utils/errors';
import { latitudeField, longitudeField, parseOptionalNumber, publishedContactShape, validateSchedules } from '../utils/shopForm';

const OwnerMenuPanel = lazy(() => import('../components/owner/OwnerMenuPanel').then(module => ({ default: module.OwnerMenuPanel })));
const OwnerShelfPanel = lazy(() => import('../components/moderation/AdminCoffeeShelfEditor').then(module => ({ default: module.AdminCoffeeShelfEditor })));
const OwnerLoyaltyPanel = lazy(() => import('./OwnerShopLoyaltyPage').then(module => ({ default: module.OwnerShopLoyaltyPanel })));
const OwnerQrPanel = lazy(() => import('../components/owner/OwnerQrPanel').then(module => ({ default: module.OwnerQrPanel })));
const schema = z.object({
  name: z.string().trim().min(1, 'Введите название'),
  description: z.string().optional(),
  priceRange: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  status: z.union([z.literal(0), z.literal(1)]).optional(),
  ...publishedContactShape,
  cityId: z.string().optional(),
  address: z.string().optional(),
  latitude: latitudeField,
  longitude: longitudeField,
});

type FormData = z.infer<typeof schema>;
type SaveSection = 'profile' | 'hours' | 'coffee';

const segment = {
  profile: { title: 'Карточка кофейни', save: 'Сохранить карточку' },
  hours: { title: 'График работы', save: 'Сохранить график' },
  coffee: { title: 'Готовим на', save: 'Сохранить изменения' },
} as const;

const shopKey = (userId: string, shopId: string) => ['owner', userId, 'shop', shopId] as const;
const listKey = (userId: string) => ['owner', userId, 'shops'] as const;

function profileDefaults(shop: OwnerShopProfile): FormData {
  return {
    name: shop.name,
    priceRange: shop.priceRange === 4 ? undefined : shop.priceRange,
    status: shop.status === 'TemporarilyClosed' ? 1 : 0,
    description: shop.description ?? '',
    phoneNumber: shop.contacts?.phoneNumber ?? '',
    email: shop.contacts?.email ?? '',
    siteLink: shop.contacts?.siteLink ?? '',
    instagramLink: shop.contacts?.instagramLink ?? '',
    cityId: shop.location?.cityId ?? shop.cityId ?? '',
    address: shop.location?.address ?? '',
    latitude: shop.location?.latitude == null ? '' : String(shop.location.latitude),
    longitude: shop.location?.longitude == null ? '' : String(shop.location.longitude),
  };
}

function requiredProfile(shop: OwnerShopProfile): UpdateOwnerShopRequest {
  return {
    name: shop.name, description: shop.description ?? null,
    phoneNumber: shop.contacts?.phoneNumber ?? null, email: shop.contacts?.email ?? null,
    siteLink: shop.contacts?.siteLink ?? null, instagramLink: shop.contacts?.instagramLink ?? null,
  };
}

function catalogIds(shop: OwnerShopProfile) {
  return {
    equipmentIds: shop.equipmentIds ?? [], beanIds: shop.beanIds ?? [],
    roasterIds: shop.roasterIds ?? [], brewMethodIds: shop.brewMethodIds ?? [],
  };
}

function EditField({ label, registration, error, inputMode }: {
  label: string;
  registration: UseFormRegisterReturn;
  error?: string;
  inputMode?: 'tel' | 'email' | 'url' | 'decimal';
}) {
  const id = `owner-${registration.name}`;
  return <div className="min-w-0">
    <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
    <Input id={id} {...registration} inputMode={inputMode} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} />
    {error && <p id={`${id}-error`} className="mt-1 text-sm text-red-700 dark:text-red-300">{error}</p>}
  </div>;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <Card className="space-y-4 p-4 sm:p-5"><h4 className="font-display font-semibold">{title}</h4>{children}</Card>;
}

export function OwnerShopEditPage() {
  const { id, '*': subroute } = useParams();
  const [search] = useSearchParams();
  const active = ownerSectionFromUrl(subroute, search.get('section'));
  const { user } = useUser();
  const query = useQuery({
    queryKey: shopKey(user?.id ?? '', id ?? ''),
    queryFn: () => getOwnerShopById(id!).then(result => result.data),
    enabled: Boolean(id && user && active),
    retry: false,
  });
  if (!id || !active) return <Navigate to="/my-shops" replace />;
  if (query.isError) return <LoadError message={getErrorMessage(query.error, 'Не удалось открыть кофейню')} retrying={query.isFetching} onRetry={() => void query.refetch()} />;
  if (!query.data || !user) return <p role="status" className="text-sm text-text-muted">Загружаем кофейню…</p>;
  return <OwnerShopEditor key={`${user.id}:${id}`} userId={user.id} active={active} shop={query.data} />;
}

function OwnerShopEditor({ userId, active, shop }: { userId: string; active: OwnerSection; shop: OwnerShopProfile }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { data: catalogs, isPending: catalogsLoading, isError: catalogsError } = useQuery({
    queryKey: ['owner', userId, 'catalogs', shop.id],
    queryFn: ({ signal }) => readOwnerCatalogs(shop.id, signal),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const [editorialDirty, setEditorialDirty] = useState(false);
  const [factualDraft, setFactualDraft] = useState<{ selected: string[]; scope: string[] } | null>(null);
  const factualTags = catalogs?.tags?.filter(tag => tag.policy === 'Factual');
  const approvedTag = (tag: { id: string; slug: string }) => shop.tagIds?.includes(tag.id) || shop.tagSlugs?.includes(tag.slug) || shop.tags?.some(item => item.id === tag.id || item.slug === tag.slug);
  const currentFactual = factualTags?.filter(approvedTag).map(tag => tag.slug) ?? [];
  const selectedFactual = factualDraft?.selected ?? currentFactual;
  // Keep the entire scope from the first edit: a catalog refresh must not silently clear newly factual tags.
  const scopeChanged = factualDraft && (factualDraft.scope.length !== factualTags?.length ||
    factualTags.some(tag => !factualDraft.scope.includes(tag.id)));
  const factualDirty = factualDraft !== null && (selectedFactual.length !== currentFactual.length || selectedFactual.some(slug => !currentFactual.includes(slug)));
  const [menuDirty, setMenuDirty] = useState(false);
  const [menuVisited, setMenuVisited] = useState(active === 'menu');
  const [hours, setHours] = useState(() => shop.schedules ?? []);
  const [hoursDirty, setHoursDirty] = useState(false);
  const [coffee, setCoffee] = useState(() => catalogIds(shop));
  const [coffeeDirty, setCoffeeDirty] = useState(false);
  const [photosDirty, setPhotosDirty] = useState(false);
  const [shelfDirty, setShelfDirty] = useState(false);
  const [shelfVisited, setShelfVisited] = useState(active === 'shelf');
  const [loyaltyDirty, setLoyaltyDirty] = useState(false);
  const [loyaltyVisited, setLoyaltyVisited] = useState(active === 'loyalty');
  const [confirmExit, setConfirmExit] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const { control, register, reset, setError, handleSubmit, formState: { errors, dirtyFields, isDirty } } = useForm<FormData>({
    defaultValues: profileDefaults(shop), resolver: zodResolver(schema),
  });

  useEffect(() => { if (active === 'menu') setMenuVisited(true); if (active === 'loyalty') setLoyaltyVisited(true); if (active === 'shelf') setShelfVisited(true); }, [active]);
  const drafts = new Set<OwnerSection>();
  if (isDirty || factualDirty) drafts.add('profile');
  if (hoursDirty) drafts.add('hours');
  if (coffeeDirty) drafts.add('coffee');
  if (photosDirty) drafts.add('photos');
  if (menuDirty) drafts.add('menu');
  if (shelfDirty) drafts.add('shelf');
  if (loyaltyDirty) drafts.add('loyalty');

  const apply = (next: OwnerShopProfile) => {
    qc.setQueryData(shopKey(userId, shop.id), next);
    void qc.invalidateQueries({ queryKey: listKey(userId) });
  };
  const save = useMutation({
    mutationFn: ({ data }: { section: SaveSection; data: UpdateOwnerShopRequest }) =>
      updateOwnerShop(shop.id, data, shop.profileRevision),
    onSuccess: ({ data }, { section }) => {
      apply(data);
      if (section === 'profile') { reset(profileDefaults(data)); setFactualDraft(null); }
      if (section === 'hours') { setHours(data.schedules ?? []); setHoursDirty(false); }
      if (section === 'coffee') { setCoffee(catalogIds(data)); setCoffeeDirty(false); }
      showToast('Изменения сохранены', 'success');
    },
  });
  const photoAction = useMutation({
    mutationFn: (command: { kind: 'order' | 'delete'; ids: string[] } | { kind: 'add'; files: File[] }) => {
      if (command.kind === 'order') return reorderOwnerShopPhotos(shop.id, command.ids);
      if (command.kind === 'delete') return deleteOwnerShopPhotos(shop.id, { photoIds: command.ids });
      if (command.kind === 'add') return uploadShopPhotoFiles(command.files).then(photos => attachOwnerShopPhotos(shop.id, { photos }));
      throw new Error('Неизвестное действие');
    },
    onSuccess: ({ data }, command) => {
      apply(data);
      showToast(command.kind === 'add' ? 'Фото добавлены' : command.kind === 'delete' ? 'Фото удалены' : 'Порядок фотографий сохранён', 'success');
    },
  });

  const busy = save.isPending || photoAction.isPending;
  const hasDrafts = drafts.size > 0 || editorialDirty;
  useEffect(() => {
    if (!hasDrafts && !busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasDrafts, busy]);

  function guardBack(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || (!hasDrafts && !busy)) return;
    event.preventDefault();
    if (!busy) setConfirmExit(true);
  }

  const conflict = save.error instanceof ApiRequestError && save.error.status === 409;
  const sectionHeader = (section: SaveSection) => (
    <div className="sticky top-0 z-10 -mx-1 mb-4 bg-background-light px-1 pb-2 dark:bg-background-dark">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`owner-${section}`} className="font-display text-lg font-bold">{segment[section].title}</h3>
        <Button type="submit" form={`owner-form-${section}`} className="min-h-11 shrink-0"
          loading={save.isPending && save.variables?.section === section}
          disabled={busy || conflict || (section === 'profile' && !!scopeChanged) || !drafts.has(section)}>{segment[section].save}</Button>
      </div>
      {(save.variables?.section === section && save.isError || section === 'hours' && scheduleError) && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">
          {section === 'hours' && scheduleError ? scheduleError : conflict
            ? 'Карточку изменили в другом окне. Обновите страницу перед повторным сохранением.'
            : getErrorMessage(save.error, 'Не удалось сохранить изменения')}
        </p>
      )}
    </div>
  );

  const saveProfile = handleSubmit(values => {
    if (busy || conflict || scopeChanged || (!isDirty && !factualDirty) || (factualDirty && !factualTags)) return;
    const addressChanged = dirtyFields.cityId || dirtyFields.address || dirtyFields.latitude || dirtyFields.longitude;
    if (addressChanged && !values.cityId) {
      setError('cityId', { message: 'Выберите город' }, { shouldFocus: true });
      return;
    }
    save.mutate({ section: 'profile', data: {
      name: values.name, description: values.description || null,
      ...(!shop.isHidden && shop.status !== 'PermanentlyClosed' && dirtyFields.status && values.status !== undefined ? { status: values.status } : {}),
      ...(dirtyFields.priceRange && values.priceRange !== undefined ? { priceRange: values.priceRange } : {}),
      ...(factualDirty && factualDraft && factualTags ? {
        factualTagIds: factualTags.filter(tag => selectedFactual.includes(tag.slug)).map(tag => tag.id),
        factualTagScopeIds: factualDraft.scope,
      } : {}),
      phoneNumber: values.phoneNumber || null, email: values.email || null,
      siteLink: values.siteLink || null, instagramLink: values.instagramLink || null,
      ...(addressChanged ? { location: { cityId: values.cityId, address: values.address || undefined,
        latitude: parseOptionalNumber(values.latitude), longitude: parseOptionalNumber(values.longitude) } } : {}),
    } });
  });

  return (
    <OwnerWorkspace shop={shop} active={active} drafts={drafts} guardBack={guardBack}>
      <section hidden={active !== 'profile'} aria-labelledby="owner-profile">
        {sectionHeader('profile')}
        <form id="owner-form-profile" className="space-y-4" onSubmit={(event) => {
          void saveProfile(event);
        }} noValidate>
          <fieldset disabled={busy} className="space-y-4 [&_:is(input,textarea,select)]:scroll-mt-24">
            <Group title="Основное">
              {!shop.isHidden && shop.status !== 'PermanentlyClosed' && <div>
                <label htmlFor="owner-status" className="mb-1.5 block text-sm font-medium">Статус работы</label>
                <Controller name="status" control={control} render={({ field }) =>
                  <NativeSelect id="owner-status" name={field.name} ref={field.ref} onBlur={field.onBlur}
                    value={String(field.value ?? (shop.status === 'TemporarilyClosed' ? 1 : 0))}
                    onChange={event => field.onChange(event.target.value === '1' ? 1 : 0)}>
                    <option value="0">Открыта</option>
                    <option value="1">Временно закрыта</option>
                  </NativeSelect>} />
              </div>}
              <EditField label="Название" registration={register('name')} error={errors.name?.message} />
              <div><label htmlFor="owner-description" className="mb-1.5 block text-sm font-medium">Описание</label>
                <Textarea id="owner-description" {...register('description')} rows={3} /></div>
            </Group>
            <Group title="Цена и особенности">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)] lg:gap-5">
                <div className="min-w-0 space-y-3">
                  <fieldset className="min-w-0 max-w-sm">
                    <legend className="mb-1.5 text-sm font-medium">Цена капучино, BYN</legend>
                    <Controller name="priceRange" control={control} render={({ field }) =>
                      <PriceRangePicker compact value={field.value ?? shop.priceRange} onChange={value => {
                        if (value === 1 || value === 2 || value === 3) field.onChange(value);
                      }} disabled={busy} />} />
                  </fieldset>
                  {!!factualTags?.length && <fieldset className="min-w-0">
                    <legend className="mb-1.5 text-sm font-medium">Удобства и услуги</legend>
                    <CatalogTagChips value={selectedFactual} disabled={busy || !!scopeChanged}
                      onChange={selected => setFactualDraft({ selected, scope: factualDraft?.scope ?? factualTags.map(tag => tag.id) })}
                      options={factualTags.map(tag => ({ slug: tag.slug, label: catalogTagLabel(tag.slug, tag.name) }))} />
                  </fieldset>}
                  {scopeChanged && <p role="alert" className="text-sm text-red-700 dark:text-red-300">Список особенностей изменился. Обновите страницу перед сохранением.</p>}
                  {!scopeChanged && catalogsError && <p className="text-sm text-text-muted">Список тегов недоступен. Цену и остальные поля можно сохранить.</p>}
                </div>
                <OwnerEditorialPanel userId={userId} shop={shop} tags={catalogs?.tags}
                  active={active === 'profile'} onDirtyChange={setEditorialDirty} />
              </div>
            </Group>
            <Group title="Адрес">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="owner-city" className="mb-1.5 block text-sm font-medium">Город</label>
                  <Controller name="cityId" control={control} render={({ field }) => (
                  <NativeSelect id="owner-city" {...field} value={field.value ?? ''} disabled={catalogsLoading || catalogsError}
                    aria-invalid={Boolean(errors.cityId)} aria-describedby={errors.cityId ? 'owner-city-error' : undefined}>
                    <option value="">Выберите город</option>
                    {field.value && !catalogs?.cities.some(city => city.id === field.value) && <option value={field.value}>Текущий город</option>}
                    {(catalogs?.cities ?? []).map(city => <option key={city.id} value={city.id}>{city.name}</option>)}
                  </NativeSelect>
                  )} />
                  {errors.cityId && <p id="owner-city-error" className="mt-1 text-sm text-red-700 dark:text-red-300">{errors.cityId.message}</p>}
                </div>
                <EditField label="Улица и номер дома" registration={register('address')} />
              </div>
              {catalogsError && <p className="text-sm text-text-muted">Список городов сейчас недоступен. Остальные поля можно сохранить.</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                  <EditField label="Широта" registration={register('latitude')} error={errors.latitude?.message} inputMode="decimal" />
                  <EditField label="Долгота" registration={register('longitude')} error={errors.longitude?.message} inputMode="decimal" />
              </div>
            </Group>
            <Group title="Контакты">
              <div className="grid gap-4 sm:grid-cols-2">
                <EditField label="Телефон" registration={register('phoneNumber')} inputMode="tel" />
                <EditField label="Электронная почта" registration={register('email')} error={errors.email?.message} inputMode="email" />
                <EditField label="Сайт" registration={register('siteLink')} error={errors.siteLink?.message} inputMode="url" />
                <EditField label="Instagram" registration={register('instagramLink')} error={errors.instagramLink?.message} inputMode="url" />
              </div>
            </Group>
          </fieldset>
        </form>
      </section>
      <section hidden={active !== 'hours'} aria-labelledby="owner-hours">
        {sectionHeader('hours')}
        <form id="owner-form-hours" className="space-y-4" noValidate onSubmit={event => {
          event.preventDefault();
          if (busy || conflict || !hoursDirty) return;
          const error = validateSchedules(hours);
          setScheduleError(error);
          if (!error) save.mutate({ section: 'hours', data: { ...requiredProfile(shop), schedules: hours } });
        }}>
          <Card className="p-3 sm:p-5">
            {hours.length ? (
              <fieldset disabled={busy}><ScheduleEditor value={hours} onChange={next => {
                setHours(next); setHoursDirty(true); setScheduleError(null);
              }} compact ownerView disabled={busy} /></fieldset>
            ) : <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-text-muted">График не задан</p>
              <Button variant="secondary" disabled={busy} onClick={() => { setHours(getDefaultSchedules()); setHoursDirty(true); }}>Задать график</Button>
            </div>}
          </Card>
        </form>
      </section>
      <section hidden={active !== 'photos'} aria-labelledby="owner-photos">
        <h3 id="owner-photos" className="mb-4 font-display text-lg font-bold">Фотографии</h3>
        <PhotoOrderEditor compact photos={shop.photos} onDirtyChange={setPhotosDirty}
          isSaving={save.isPending || photoAction.isPending && photoAction.variables?.kind === 'order'}
          isUploading={photoAction.isPending && photoAction.variables?.kind === 'add'}
          isDeleting={photoAction.isPending && photoAction.variables?.kind === 'delete'}
          onSave={ids => photoAction.mutateAsync({ kind: 'order', ids })}
          onAddFiles={files => photoAction.mutateAsync({ kind: 'add', files })}
          onDelete={ids => photoAction.mutateAsync({ kind: 'delete', ids })} />
      </section>
      <div hidden={active !== 'coffee' && active !== 'shelf'} className="space-y-3">
        <nav className="flex flex-wrap gap-2" aria-label="Разделы кофе">
          <Button asChild size="sm" variant={active === 'coffee' ? 'primary' : 'secondary'}><Link
            aria-current={active === 'coffee' ? 'page' : undefined} to={ownerSectionPath(shop.id, 'coffee')}>Готовим на</Link></Button>
          <Button asChild size="sm" variant={active === 'shelf' ? 'primary' : 'secondary'}><Link
            aria-current={active === 'shelf' ? 'page' : undefined} to={ownerSectionPath(shop.id, 'shelf')}>Продаём в пачках</Link></Button>
        </nav>
      <section hidden={active !== 'coffee'} aria-labelledby="owner-coffee">
        {sectionHeader('coffee')}
        <form id="owner-form-coffee" className="space-y-4" onSubmit={event => {
          event.preventDefault();
          if (!busy && !conflict && coffeeDirty && catalogs) save.mutate({ section: 'coffee', data: { ...requiredProfile(shop), catalogs: coffee } });
        }}>
          {catalogsLoading && <p role="status" className="text-sm text-text-muted">Загружаем справочники…</p>}
          {catalogsError && <p role="alert" className="text-sm text-text-muted">Справочник сейчас недоступен. Данные кофейни не изменились.</p>}
          {catalogs && <Card className="p-4 sm:p-5">
            <fieldset disabled={busy} className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {([
                ['equipmentIds', 'Оборудование', catalogs.equipments.map(item => ({ id: item.id, name: item.name, subtitle: [item.brand, item.model].filter(Boolean).join(' ') }))],
                ['beanIds', 'Зёрна', catalogs.beans],
                ['roasterIds', 'Обжарщики', catalogs.roasters],
                ['brewMethodIds', 'Способы заваривания', catalogs.brewMethods],
              ] as const).map(([field, label, items]) => <CatalogMultiSelect key={field} label={label}
                items={items.map(item => ({ id: item.id, name: item.name, subtitle: 'subtitle' in item ? item.subtitle as string : undefined }))}
                selectedIds={coffee[field]} onChange={value => { setCoffee(current => ({ ...current, [field]: value })); setCoffeeDirty(true); }} />)}
            </fieldset>
          </Card>}
        </form>
      </section>
      {(active === 'shelf' || shelfVisited) && <section hidden={active !== 'shelf'} aria-label="Продажа кофе в пачках">
        <Suspense fallback={<p role="status" className="text-sm text-text-muted">Загружаем полку…</p>}>
          <OwnerShelfPanel key={userId} shopId={shop.id} active={active === 'shelf'} ownerId={userId} profileRevision={shop.profileRevision} onDirtyChange={setShelfDirty} />
        </Suspense>
      </section>}
      </div>
      {(active === 'menu' || menuVisited) && <section hidden={active !== 'menu'} aria-labelledby="owner-menu">
        <h3 id="owner-menu" className="mb-4 font-display text-lg font-bold">Меню</h3>
        <Suspense fallback={<p role="status" className="text-sm text-text-muted">Загружаем меню…</p>}>
          <OwnerMenuPanel userId={userId} shopId={shop.id} active={active === 'menu'} onDirtyChange={setMenuDirty} />
        </Suspense>
      </section>}
      {(active === 'loyalty' || loyaltyVisited) && <section hidden={active !== 'loyalty'} aria-labelledby="owner-loyalty">
        <h3 id="owner-loyalty" className="mb-4 font-display text-lg font-bold">Лояльность</h3>
        <Suspense fallback={<p role="status" className="text-sm text-text-muted">Загружаем лояльность…</p>}>
          <OwnerLoyaltyPanel shop={shop} onDirtyChange={setLoyaltyDirty} />
        </Suspense>
      </section>}
      {active === 'qr' && <section aria-labelledby="owner-qr">
        <h3 id="owner-qr" className="mb-4 font-display text-lg font-bold">QR кофейни</h3>
        <Suspense fallback={<p role="status" className="text-sm text-text-muted">Готовим QR…</p>}>
          <OwnerQrPanel shop={shop} accountId={userId} />
        </Suspense>
      </section>}
      <ConfirmDialog isOpen={confirmExit} title="Выйти без сохранения?"
        message="Несохранённые изменения в этой кофейне будут потеряны."
        cancelLabel="Остаться" confirmLabel="Выйти"
        onCancel={() => setConfirmExit(false)} onConfirm={() => navigate('/my-shops')} />
    </OwnerWorkspace>
  );
}
