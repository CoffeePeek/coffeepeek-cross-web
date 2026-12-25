import { Input } from '@/src/components/ui/Input';
import { NativeSelect } from '@/src/components/ui/NativeSelect';
import { Textarea } from '@/src/components/ui/Textarea';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AdminShopSchedule,
  attachPublishedShopPhotos,
  deletePublishedShopPhotos,
  getPublishedShopById,
  getModerationShopById,
  updatePublishedShop,
  createPublishedShop,
  reorderPublishedShopPhotos,
  patchPublishedShopFocus,
  assignShopTags,
  setPublishedShopVisibility,
} from '../api/admin';
import { uploadShopPhotoFiles } from '../api/photos';
import { getAdminShopTags } from '../api/catalogs';
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { useCatalogs } from '../hooks/useCatalogs';
import { useToast } from '../contexts/ToastContext';
import { getUnavailableShopTags, resolveActiveShopTagIds } from '../utils/shopTags';
import { getErrorMessage } from '../utils/errors';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { BusinessOwnerPanel } from '../components/ownership/BusinessOwnerPanel';
import { ShopPhotoSources } from '../components/shops/ShopPhotoSources';
import { PhotoOrderEditor } from '../components/PhotoOrderEditor';
import { PriceRangePicker } from '../components/PriceRangePicker';
import { ScheduleEditor, getDefaultSchedules } from '../components/moderation/ScheduleEditor';
import { AdminCoffeeShelfEditor } from '../components/moderation/AdminCoffeeShelfEditor';
import { CatalogMultiSelect } from '../components/moderation/CatalogMultiSelect';
import {
  COFFEE_SHOP_STATUS_LABELS,
  COFFEE_SHOP_STATUS_OPTIONS,
  coffeeShopStatusBadgeVariant,
} from '../constants/coffeeShopStatus';
import { parsePriceRange } from '../constants/priceRange';
import { COFFEE_WAVE_FORM_VALUES, COFFEE_WAVE_OPTIONS, coffeeWaveFromSelect } from '../constants/coffeeWave';
import { CATALOG_TAG_OPTIONS, catalogTagLabel, CoffeeFocus } from '../constants/shopCatalog';
import { CatalogTagChips, CoffeeFocusPicker, FocusBadge } from '../components/shops/catalogControls';
import { MenuEditor } from '../components/menu/MenuEditor';
import { ShopSubmissionInfo } from '../components/ShopSubmissionInfo';
import { PhotoGallery } from '../components/moderation/PhotoGallery';
import { LoadError } from '../components/ui/LoadError';
import {
  attachPublishedShopMenuPhotos,
  deletePublishedShopMenuPhotos,
  getPublishedShopMenu,
  parsePublishedShopMenu,
  updatePublishedShopMenu,
} from '../api/menu';
import {
  latitudeField,
  longitudeField,
  parseOptionalNumber,
  publishedContactShape,
  validateSchedules,
} from '../utils/shopForm';

const MAX_SHOP_TAGS = 20;

const schema = z.object({
  name: z.string().min(1, 'Обязательное поле'),
  description: z.string().optional(),
  coffeeWave: z.enum(COFFEE_WAVE_FORM_VALUES),
  priceRange: z.coerce.number<number>().min(1).max(4),
  status: z.enum(['Active', 'TemporarilyClosed', 'PermanentlyClosed']),
  isNew: z.boolean(),
  cityId: z.string().optional(),
  address: z.string().optional(),
  latitude: latitudeField,
  longitude: longitudeField,
  ...publishedContactShape,
});

const createSchema = schema.extend({
  name: z.string().trim().min(1, 'Введите название').max(100, 'До 100 символов'),
  description: z.string().max(500, 'До 500 символов').optional(),
  phoneNumber: publishedContactShape.phoneNumber.refine(value => !value || value.length <= 20, 'До 20 символов'),
  email: publishedContactShape.email.refine(value => !value || value.length <= 255, 'До 255 символов'),
  instagramLink: publishedContactShape.instagramLink.refine(value => !value || value.length <= 255, 'До 255 символов'),
  siteLink: publishedContactShape.siteLink.refine(value => !value || value.length <= 2048, 'До 2048 символов'),
  cityId: z.string().trim().min(1, 'Выберите город').optional().refine(Boolean, 'Выберите город'),
  address: z.string().trim().max(500, 'До 500 символов').optional().refine(Boolean, 'Введите адрес'),
  latitude: latitudeField.refine(value => Boolean(value?.trim()), 'Укажите широту'),
  longitude: longitudeField.refine(value => Boolean(value?.trim()), 'Укажите долготу'),
});

type FormData = z.infer<typeof schema>;
type EditorTab = 'card' | 'photos' | 'menu' | 'shelf' | 'management';
const EDITOR_TABS: { key: EditorTab; label: string }[] = [
  { key: 'card', label: 'Карточка' }, { key: 'photos', label: 'Фото' },
  { key: 'menu', label: 'Меню' }, { key: 'shelf', label: 'Полка зерна' }, { key: 'management', label: 'Управление' },
];

function EditorSection({ title, children }: {
  title: string; children: React.ReactNode;
}) {
  return <section aria-label={title} className="border-t border-border-light py-4 dark:border-border-dark">
    <h3 className="mb-3 text-sm font-semibold">{title}</h3>
    {children}
  </section>;
}

const UnsavedHint = () => <p role="status" className="mt-3 text-xs font-medium text-amber-800 dark:text-amber-300">Не сохранено</p>;

export const CreateShopPage = () => <PublishedShopEditPage creating id="" />;

export const PublishedShopEditPage: React.FC<{ id: string; submissionId?: string; creating?: boolean }> = ({ id, submissionId, creating = false }) => {
  const [hidden, setHidden] = useState(true);
  const navigate = useNavigate();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<EditorTab>('card');
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const formId = `published-shop-form-${id}`;
  const fieldId = (name: keyof FormData) => `${formId}-${name}`;
  const tabId = (tab: EditorTab) => `shop-editor-${id}-tab-${tab}`;
  const panelId = (tab: EditorTab) => `shop-editor-${id}-panel-${tab}`;
  useEffect(() => { setActiveTab('card'); setScheduleError(null); }, [id]);
  const [focus, setFocus] = useState<CoffeeFocus | undefined>(creating ? 'coffee_bar' : undefined);
  const [tagSelection, setTagSelection] = useState<{ shopId: string; slugs: string[] } | null>(creating ? { shopId: id, slugs: [] } : null);
  const [schedules, setSchedules] = useState<AdminShopSchedule[]>(getDefaultSchedules());
  const [equipmentIds, setEquipmentIds] = useState<string[]>([]);
  const [beanIds, setBeanIds] = useState<string[]>([]);
  const [roasterIds, setRoasterIds] = useState<string[]>([]);
  const [brewMethodIds, setBrewMethodIds] = useState<string[]>([]);
  const [schedulesTouched, setSchedulesTouched] = useState(false);
  const [hadSchedules, setHadSchedules] = useState(false);
  // Schedule and catalog edits live outside react-hook-form.
  const [extraDirty, setExtraDirty] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'hide' | null>(null);
  const initializedShopId = useRef<string | null>(null);

  const { data: shop, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['admin', 'published-shop', id],
    queryFn: () => getPublishedShopById(id!).then((r) => r.data),
    enabled: !!id,
  });

  const moderationId = submissionId ?? shop?.moderationId;
  const submission = useQuery({
    queryKey: ['admin', 'shop', moderationId],
    queryFn: () => getModerationShopById(moderationId!).then(response => response.data),
    enabled: Boolean(moderationId) && activeTab === 'management',
  });

  const { data: shopMenu, isError: menuError, refetch: refetchMenu, isFetching: menuFetching } = useQuery({
    queryKey: ['admin', 'published-shop-menu', id],
    queryFn: () => getPublishedShopMenu(id!).then((r) => r.data),
    enabled: !!id,
    refetchInterval: (query) => {
      const status = query.state.data?.menu?.parseStatus;
      return status === 'Pending' || status === 'Running' ? 2500 : false;
    },
  });

  const { data: catalogTags = [], isPending: catalogTagsLoading, isError: catalogTagsError } = useQuery({
    queryKey: ['admin', 'catalogs', 'shop-tags'],
    queryFn: () => getAdminShopTags().then((r) => r.data ?? []),
    staleTime: 5 * 60 * 1000,
  });

  const shopTagsAvailable = creating || shop?.tags !== undefined || shop?.tagSlugs !== undefined || shop?.tagIds !== undefined;
  const selectedTagSlugs = tagSelection && tagSelection.shopId === id ? tagSelection.slugs : [];
  const unavailableTags = getUnavailableShopTags(selectedTagSlugs, catalogTags);
  const tagsReady = Boolean(tagSelection && tagSelection.shopId === id) && !catalogTagsLoading && !catalogTagsError;

  // The tag catalog can arrive after the shop. Initialize separately from the form,
  // and preserve unsaved selections when photos, owners or other shop data refetch.
  const savedTagSlugs = useMemo(() => {
    const idToSlug = new Map(catalogTags.map((tag) => [tag.id, tag.slug]));
    return [...new Set([
      ...(shop?.tags ?? []).map((tag) => tag.slug).filter(Boolean),
      ...(shop?.tagSlugs ?? []),
      // Keep unresolved IDs so full-set replacement cannot silently drop a tag.
      ...(shop?.tagIds ?? []).map((tagId) => idToSlug.get(tagId) ?? tagId),
    ])];
  }, [shop?.tags, shop?.tagSlugs, shop?.tagIds, catalogTags]);
  useEffect(() => {
    if (!shop || !shopTagsAvailable || catalogTagsLoading || catalogTagsError || tagSelection?.shopId === shop.id) return;
    setTagSelection({ shopId: shop.id, slugs: savedTagSlugs });
  }, [shop, shopTagsAvailable, savedTagSlugs, catalogTagsLoading, catalogTagsError, tagSelection?.shopId]);

  const { data: catalogs, isLoading: catalogsLoading, refetch: retryCatalogs, isFetching: catalogFetching } = useCatalogs();

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setFocus: focusField,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormData>({
    resolver: zodResolver(creating ? createSchema : schema),
    defaultValues: { priceRange: 2, status: 'Active', isNew: false, coffeeWave: '' },
    shouldFocusError: false,
  });

  // Initialize once per shop: photo/owner/menu refetches must not wipe unsaved form edits.
  useEffect(() => {
    if (!shop || initializedShopId.current === shop.id) return;
    initializedShopId.current = shop.id;
    reset({
      name: shop.name,
      description: shop.description ?? '',
      coffeeWave: String(shop.coffeeWave ?? '') as FormData['coffeeWave'],
      priceRange: parsePriceRange(shop.priceRange) ?? 2,
      status: shop.status,
      isNew: shop.isNew,
      cityId: shop.location?.cityId ?? shop.cityId ?? '',
      address: shop.location?.address ?? '',
      latitude:
        shop.location?.latitude != null && shop.location.latitude !== null
          ? String(shop.location.latitude)
          : '',
      longitude:
        shop.location?.longitude != null && shop.location.longitude !== null
          ? String(shop.location.longitude)
          : '',
      phoneNumber: shop.contacts?.phoneNumber ?? '',
      email: shop.contacts?.email ?? '',
      siteLink: shop.contacts?.siteLink ?? '',
      instagramLink: shop.contacts?.instagramLink ?? '',
    });
    setHadSchedules(Boolean(shop.schedules?.length));
    setSchedules(shop.schedules?.length ? shop.schedules : getDefaultSchedules());
    setSchedulesTouched(false);
    setEquipmentIds(shop.equipmentIds ?? []);
    setBeanIds(shop.beanIds ?? []);
    setRoasterIds(shop.roasterIds ?? []);
    setBrewMethodIds(shop.brewMethodIds ?? []);
    setFocus(shop.coffeeFocus);
    setExtraDirty(false);
  }, [shop, reset]);

  const sendSchedules = schedulesTouched || hadSchedules;
  // Card, type and tags are saved by separate requests, so each reports its own unsaved state.
  const cardDirty = isDirty || extraDirty;
  const focusDirty = Boolean(shop && focus && focus !== shop.coffeeFocus);
  const tagsDirty = tagsReady && (selectedTagSlugs.length !== savedTagSlugs.length || selectedTagSlugs.some((slug) => !savedTagSlugs.includes(slug)));
  const confirmLeave = useUnsavedChangesGuard(cardDirty || focusDirty || tagsDirty);

  const saveMutation = useMutation({
    mutationFn: (data: FormData) => {
      const details = {
        name: data.name,
        description: data.description ?? null,
        coffeeWave: coffeeWaveFromSelect(data.coffeeWave),
        priceRange: data.priceRange,
        status: data.status,
        isNew: data.isNew,
        location: {
          cityId: data.cityId || undefined,
          address: data.address || undefined,
          latitude: parseOptionalNumber(data.latitude),
          longitude: parseOptionalNumber(data.longitude),
        },
        contacts: {
          phoneNumber: data.phoneNumber || null,
          email: data.email || null,
          siteLink: data.siteLink || null,
          instagramLink: data.instagramLink || null,
        },
        // Don't publish template hours for a shop that never had a schedule.
        schedules: sendSchedules ? schedules : undefined,
        catalogs: {
          equipmentIds,
          beanIds,
          roasterIds,
          brewMethodIds,
        },
      };
      if (!creating) return updatePublishedShop(id, details);
      const { cityId, address, latitude, longitude } = details.location;
      if (!cityId || !address || latitude == null || longitude == null || !focus) throw new Error('Заполните адрес, координаты и тип');
      const tagIds = resolveActiveShopTagIds(selectedTagSlugs, catalogTags);
      return createPublishedShop({ ...details, location: { cityId, address, latitude, longitude }, focus, tagIds, isHidden: hidden });
    },
    onSuccess: (response, data) => {
      if (creating) {
        qc.invalidateQueries({ queryKey: ['admin', 'published-shops'] });
        qc.invalidateQueries({ queryKey: ['admin', 'stats'] });
        showToast(response.data.isHidden ? 'Кофейня создана и пока скрыта' : 'Кофейня опубликована', 'success');
        navigate('/published-shops/' + encodeURIComponent(response.data.id), { replace: true });
        return;
      }
      if (sendSchedules) setHadSchedules(true);
      reset(data);
      setExtraDirty(false);
      showToast('Кофейня обновлена', 'success');
      qc.setQueryData(['admin', 'published-shop', id], response.data);
      qc.invalidateQueries({ queryKey: ['admin', 'published-shop', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'published-shops'] });
    },
    onError: (err: unknown) => showToast(getErrorMessage(err, 'Ошибка'), 'error'),
  });

  const focusMutation = useMutation({
    mutationFn: (coffeeFocus: CoffeeFocus) => patchPublishedShopFocus(id!, coffeeFocus),
    onSuccess: (response) => {
      qc.setQueryData(['admin', 'published-shop', id], response.data);
      showToast('Фокус кофейни сохранён', 'success');
    },
    onError: (err: unknown) => showToast(getErrorMessage(err, 'Не удалось сохранить фокус'), 'error'),
  });

  const photoOrderMutation = useMutation({
    mutationFn: (photoIds: string[]) => reorderPublishedShopPhotos(id!, photoIds),
    onSuccess: (response) => {
      qc.setQueryData(['admin', 'published-shop', id], response.data);
      qc.invalidateQueries({ queryKey: ['admin', 'published-shops'] });
      showToast('Порядок фотографий сохранён', 'success');
    },
    onError: (err: unknown) => showToast(getErrorMessage(err, 'Не удалось сохранить порядок фотографий'), 'error'),
  });

  const photoAddMutation = useMutation({
    mutationFn: async (files: File[]) => {
      const uploaded = await uploadShopPhotoFiles(files);
      return attachPublishedShopPhotos(id!, { photos: uploaded });
    },
    onSuccess: (response) => {
      qc.setQueryData(['admin', 'published-shop', id], response.data);
      qc.invalidateQueries({ queryKey: ['admin', 'published-shops'] });
      showToast('Фото добавлены', 'success');
    },
    onError: (err: unknown) => showToast(getErrorMessage(err, 'Не удалось добавить фото'), 'error'),
  });

  const photoDeleteMutation = useMutation({
    mutationFn: (photoIds: string[]) => deletePublishedShopPhotos(id!, { photoIds }),
    onSuccess: (response) => {
      qc.setQueryData(['admin', 'published-shop', id], response.data);
      qc.invalidateQueries({ queryKey: ['admin', 'published-shops'] });
      showToast('Фото удалены', 'success');
    },
    onError: (err: unknown) => showToast(getErrorMessage(err, 'Не удалось удалить фото'), 'error'),
  });

  const tagsMutation = useMutation({
    mutationFn: async (slugs: string[]) => {
      // PUT replaces the full set: never send a partial list (that would silently drop tags).
      if (!tagsReady) {
        throw new Error('Каталог тегов не загружен — теги не сохранены');
      }
      return assignShopTags(id!, resolveActiveShopTagIds(slugs, catalogTags));
    },
    onSuccess: () => {
      showToast('Теги сохранены', 'success');
      qc.invalidateQueries({ queryKey: ['admin', 'published-shop', id] });
    },
    onError: (err: unknown) => showToast(getErrorMessage(err, 'Не удалось сохранить теги'), 'error'),
  });

  const visibilityMutation = useMutation({
    mutationFn: (hidden: boolean) => setPublishedShopVisibility(id!, hidden),
    onMutate: async (hidden) => {
      await qc.cancelQueries({ queryKey: ['admin', 'published-shop', id] });
      const previous = qc.getQueryData(['admin', 'published-shop', id]);
      qc.setQueryData(['admin', 'published-shop', id], (current: typeof shop) =>
        current ? { ...current, isHidden: hidden } : current
      );
      return { previous };
    },
    onSuccess: (response, hidden) => {
      qc.setQueryData(['admin', 'published-shop', id], (current: typeof shop) => {
        const base = response.data ?? current;
        return base ? { ...base, isHidden: hidden } : current;
      });
      qc.invalidateQueries({ queryKey: ['admin', 'published-shops'] });
      qc.invalidateQueries({ queryKey: ['browse'] });
      showToast(hidden ? 'Кофейня скрыта из приложения' : 'Кофейня снова видна в приложении', 'success');
    },
    onError: (err: unknown, _hidden, context) => {
      if (context?.previous) {
        qc.setQueryData(['admin', 'published-shop', id], context.previous);
      }
      showToast(getErrorMessage(err, 'Не удалось изменить видимость'), 'error');
    },
  });

  const handleFocusChange = (next: CoffeeFocus) => {
    setFocus(next);
  };

  const handleTagChange = (slugs: string[]) => {
    if (slugs.length > MAX_SHOP_TAGS) {
      showToast(`Максимум ${MAX_SHOP_TAGS} тегов`, 'error');
      return;
    }
    if (creating || id) setTagSelection({ shopId: id, slugs });
  };

  const tagOptions = useMemo(() => {
    const fromApi = catalogTags
      .filter((tag) => tag.isActive !== false)
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ru'))
      .map((tag) => ({ slug: tag.slug, label: catalogTagLabel(tag.slug, tag.name) }));
    return fromApi.length > 0 ? fromApi : CATALOG_TAG_OPTIONS;
  }, [catalogTags]);
  const revealFormErrors = (fields: FieldErrors<FormData>) => {
    const names = Object.keys(fields) as (keyof FormData)[];
    setActiveTab('card');
    if (names[0]) window.requestAnimationFrame(() => focusField(names[0]));
  };
  const submitCard = handleSubmit(async data => {
    const error = sendSchedules ? validateSchedules(schedules) : null;
    setScheduleError(error);
    if (error) {
      setActiveTab('card');
      window.requestAnimationFrame(() => {
        const field = document.querySelector<HTMLElement>('[data-shop-schedule] input[pattern]:invalid:not(:disabled)')
          ?? document.querySelector<HTMLElement>('[data-shop-schedule] input[pattern]:not(:disabled)');
        field?.focus();
      });
      return;
    }
    await saveMutation.mutateAsync(data).catch(() => undefined);
  }, revealFormErrors);
  const activateTabFromKeyboard = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = EDITOR_TABS.findIndex(tab => tab.key === activeTab);
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? EDITOR_TABS.length - 1
      : (current + (event.key === 'ArrowRight' ? 1 : -1) + EDITOR_TABS.length) % EDITOR_TABS.length;
    const tab = EDITOR_TABS[index].key;
    setActiveTab(tab);
    const button = document.getElementById(tabId(tab));
    button?.focus({ preventScroll: true });
    const bounds = tabsRef.current?.getBoundingClientRect();
    const item = button?.getBoundingClientRect();
    if (bounds && item) {
      if (item.left < bounds.left) tabsRef.current?.scrollBy({ left: item.left - bounds.left });
      else if (item.right > bounds.right) tabsRef.current?.scrollBy({ left: item.right - bounds.right });
    }
  };
  const fieldLabel = 'mb-1.5 block text-xs font-medium text-text-muted';
  const fieldError = (name: keyof FormData) => errors[name]
    ? <p id={`${fieldId(name)}-error`} role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">{errors[name]?.message}</p>
    : null;
  const fieldAccessibility = (name: keyof FormData) => ({
    'aria-required': creating && ['name', 'address', 'cityId', 'latitude', 'longitude'].includes(name) || undefined,
    id: fieldId(name), 'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `${fieldId(name)}-error` : undefined,
  });

  if (isError && !shop) return <LoadError message="Не удалось загрузить кофейню." onRetry={() => void refetch()} retrying={isFetching} />;
  if (!creating && (isLoading || !shop)) return <div className="mx-auto w-full max-w-[1400px] space-y-4" role="status" aria-label="Загрузка кофейни">
    <div className="h-12 w-full animate-pulse rounded-lg bg-stone-100 dark:bg-white/5" />
    <div className="h-80 animate-pulse rounded-xl bg-stone-100 dark:bg-white/5" />
  </div>;

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 pb-4">
      <div data-shop-editor-toolbar className="sticky -top-4 z-20 -mx-4 -mt-4 shrink-0 border-b border-border-light bg-background-light px-4 pt-3 dark:border-border-dark dark:bg-background-dark sm:-top-6 sm:-mx-6 sm:-mt-6 sm:px-6">
        <div className="flex items-center gap-2 pb-3 sm:gap-3">
          <Button variant="ghost" size="icon" onClick={() => confirmLeave() && navigate('/published-shops')} className="h-11 w-11 shrink-0 sm:h-9 sm:w-9" aria-label="Назад к кофейням">
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </Button>
          {shop ? <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate font-display text-lg font-bold tracking-tight sm:text-xl" title={shop.name}>{shop.name}</h2>
              <span className="hidden shrink-0 sm:inline"><FocusBadge focus={shop.coffeeFocus} /></span>
              {shop.isHidden && <Badge variant="rejected">Скрыта</Badge>}
              {shop.status !== 'Active' && <span className="hidden sm:inline"><Badge variant={coffeeShopStatusBadgeVariant(shop.status)}>{COFFEE_SHOP_STATUS_LABELS[shop.status]}</Badge></span>}
            </div>
            <p className="mt-0.5 truncate text-xs text-text-muted">{shop.location?.address || 'Адрес не указан'}</p>
          </div> : <h2 className="min-w-0 flex-1 font-display text-lg font-bold">Добавить кофейню</h2>}
          {creating ? <Button type="submit" form={formId} loading={isSubmitting || saveMutation.isPending} className="min-h-11 shrink-0 sm:min-h-9">
            {hidden ? 'Создать' : 'Опубликовать'}
          </Button> : activeTab === 'card' && <Button type="submit" form={formId} loading={isSubmitting || saveMutation.isPending} className="min-h-11 shrink-0 sm:min-h-9" aria-label="Сохранить карточку">
            <span className="sm:hidden">Сохранить</span><span className="hidden sm:inline">Сохранить карточку</span>
          </Button>}
        </div>
        {shop && <div ref={tabsRef} role="tablist" aria-label="Разделы кофейни" onKeyDown={activateTabFromKeyboard} className="flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:thin]">
          {EDITOR_TABS.map(tab => <button key={tab.key} id={tabId(tab.key)} type="button" role="tab" aria-label={tab.label} aria-selected={activeTab === tab.key}
            aria-controls={panelId(tab.key)} tabIndex={activeTab === tab.key ? 0 : -1} onClick={() => setActiveTab(tab.key)}
            className={`min-h-11 shrink-0 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus sm:min-h-9 ${activeTab === tab.key ? 'bg-primary text-stone-950' : 'text-text-muted hover:bg-stone-100 dark:hover:bg-white/5'}`}>
            {tab.label}
          </button>)}
        </div>}
      </div>

      {creating && <Card className="p-4 text-sm">
        <label className="flex items-center gap-2 font-semibold"><Input type="checkbox" checked={!hidden} onChange={event => setHidden(!event.target.checked)} />Сразу показать в приложении</label>
        <p className="mt-2 text-text-muted">{hidden ? 'Пока кофейня скрыта. Опубликовать её можно во вкладке «Управление».' : 'После создания кофейня появится в каталоге.'} Фото, меню и полку можно добавить после создания.</p>
      </Card>}
      {creating && !catalogsLoading && !catalogs?.cities?.length && <LoadError message="Нет доступных городов. Для создания кофейни нужен город." onRetry={() => void retryCatalogs()} retrying={catalogFetching} />}
      <section id={panelId('card')} role={creating ? undefined : 'tabpanel'} aria-labelledby={creating ? undefined : tabId('card')} hidden={activeTab !== 'card'}>
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <Card className="min-w-0 p-4 sm:p-5">
            <form id={formId} noValidate onSubmit={submitCard} className="space-y-4">
              {creating && <p className="text-sm text-text-muted">Обязательны название, город, адрес, широта и долгота.</p>}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <div className="sm:col-span-2">
                  <label htmlFor={fieldId('name')} className={fieldLabel}>Название</label>
                  <Input {...register('name')} {...fieldAccessibility('name')} />{fieldError('name')}
                </div>
                <div>
                  <label htmlFor={fieldId('cityId')} className={fieldLabel}>Город</label>
                  <NativeSelect key={catalogs ? 'ready' : 'loading'} {...register('cityId')} {...fieldAccessibility('cityId')}>
                    <option value="">Выберите город</option>
                    {(catalogs?.cities ?? []).map(city => <option key={city.id} value={city.id}>{city.name}</option>)}
                  </NativeSelect>{fieldError('cityId')}
                </div>
                <div>
                  <label htmlFor={fieldId('address')} className={fieldLabel}>Адрес</label>
                  <Input {...register('address')} {...fieldAccessibility('address')} placeholder="Улица и дом" />{fieldError('address')}
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={fieldId('description')} className={fieldLabel}>Описание</label>
                  <Textarea {...register('description')} {...fieldAccessibility('description')} rows={3} className="min-h-20 resize-y" />{fieldError('description')}
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={fieldId('coffeeWave')} className={fieldLabel}>Кофейная волна</label>
                  <NativeSelect {...register('coffeeWave')} {...fieldAccessibility('coffeeWave')}>
                    <option value="">Не указана</option>
                    {COFFEE_WAVE_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </NativeSelect>{fieldError('coffeeWave')}
                </div>
                <fieldset className="min-w-0 sm:col-span-2">
                  <legend className={fieldLabel}>Капучино, BYN</legend>
                  <PriceRangePicker compact value={watch('priceRange')} onChange={value => setValue('priceRange', value ?? 2, { shouldValidate: true, shouldDirty: true })} error={errors.priceRange?.message} />
                </fieldset>
              </div>

              <div>
                <EditorSection title="Координаты">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {([{ name: 'latitude', label: 'Широта', placeholder: '53.9' }, { name: 'longitude', label: 'Долгота', placeholder: '27.56' }] as const).map(field => <div key={field.name}>
                      <label htmlFor={fieldId(field.name)} className={fieldLabel}>{field.label}</label>
                      <Input {...register(field.name)} {...fieldAccessibility(field.name)} inputMode="decimal" placeholder={field.placeholder} />{fieldError(field.name)}
                    </div>)}
                  </div>
                </EditorSection>
                <EditorSection title="Контакты">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {([{ name: 'phoneNumber', label: 'Телефон', placeholder: '+375…' }, { name: 'email', label: 'Email' }, { name: 'siteLink', label: 'Сайт' }, { name: 'instagramLink', label: 'Instagram' }] as const).map(field => <div key={field.name}>
                      <label htmlFor={fieldId(field.name)} className={fieldLabel}>{field.label}</label>
                      <Input {...register(field.name)} {...fieldAccessibility(field.name)} placeholder={'placeholder' in field ? field.placeholder : undefined} />{fieldError(field.name)}
                    </div>)}
                  </div>
                </EditorSection>
                <EditorSection title="Расписание">
                  {creating && <label className="mb-3 flex min-h-11 items-center gap-2 text-sm"><Input type="checkbox" checked={schedulesTouched} onChange={event => { setSchedulesTouched(event.target.checked); setScheduleError(null); }} />Указать часы работы</label>}
                  {(!creating || schedulesTouched) && <div data-shop-schedule>
                    {scheduleError && <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">{scheduleError}</p>}
                    <ScheduleEditor compact value={schedules} onChange={next => { setSchedules(next); setSchedulesTouched(true); setExtraDirty(true); setScheduleError(null); }} />
                  </div>}
                </EditorSection>
                <EditorSection title="Оборудование и ассортимент">
                  {catalogsLoading ? <p role="status" className="text-sm text-text-muted">Загрузка справочников…</p> : <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <CatalogMultiSelect label="Оборудование" items={(catalogs?.equipments ?? []).map(item => ({ id: item.id, name: item.name, subtitle: [item.brand, item.model].filter(Boolean).join(' ') }))} selectedIds={equipmentIds} onChange={ids => { setEquipmentIds(ids); setExtraDirty(true); }} />
                    <CatalogMultiSelect label="Кофейные зёрна" items={(catalogs?.beans ?? []).map(item => ({ id: item.id, name: item.name }))} selectedIds={beanIds} onChange={ids => { setBeanIds(ids); setExtraDirty(true); }} />
                    <CatalogMultiSelect label="Обжарщики" items={(catalogs?.roasters ?? []).map(item => ({ id: item.id, name: item.name }))} selectedIds={roasterIds} onChange={ids => { setRoasterIds(ids); setExtraDirty(true); }} />
                    <CatalogMultiSelect label="Способы приготовления" items={(catalogs?.brewMethods ?? []).map(item => ({ id: item.id, name: item.name }))} selectedIds={brewMethodIds} onChange={ids => { setBrewMethodIds(ids); setExtraDirty(true); }} />
                  </div>}
                </EditorSection>
                <EditorSection title="Публикация">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-0 flex-1">
                      <label htmlFor={fieldId('status')} className={fieldLabel}>Рабочий статус</label>
                      <NativeSelect {...register('status')} {...fieldAccessibility('status')}>{COFFEE_SHOP_STATUS_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</NativeSelect>{fieldError('status')}
                    </div>
                    <label className="flex min-h-11 items-center gap-2 text-sm"><Input type="checkbox" {...register('isNew')} />Новая кофейня</label>
                  </div>
                </EditorSection>
              </div>
              {saveMutation.isError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{getErrorMessage(saveMutation.error, 'Не удалось сохранить карточку. Повторите попытку.')}</p>}
            </form>
          </Card>
          <div className="min-w-0 space-y-4">
            <Card className="p-4 sm:p-5">
              <h3 className="mb-3 text-sm font-semibold">Тип заведения</h3>
              <CoffeeFocusPicker compact value={focus} onChange={handleFocusChange} />
              {!creating && focusDirty && <UnsavedHint />}
              {!creating && <Button variant={focusDirty ? 'primary' : 'secondary'} size="sm" className="mt-3 min-h-11 w-full sm:min-h-9 sm:w-auto" disabled={!focusDirty} loading={focusMutation.isPending} onClick={() => focus && focusMutation.mutate(focus)}>Сохранить тип</Button>}
            </Card>
            <Card className="px-4 sm:px-5">
              <EditorSection title="Теги">
                {catalogTagsLoading ? <p role="status" className="mb-3 text-xs text-text-muted">Загрузка тегов…</p> : catalogTagsError || !shopTagsAvailable ? <p role="alert" className="mb-3 text-xs text-red-600 dark:text-red-400">Не удалось загрузить назначенные теги. Сохранение недоступно.</p> : null}
                <CatalogTagChips value={selectedTagSlugs} onChange={handleTagChange} options={tagOptions} disabled={!tagsReady || !catalogTags.length || tagsMutation.isPending} />
                {unavailableTags.length > 0 && (
                  <div className="mt-3 space-y-2" role="group" aria-label="Недоступные назначенные теги">
                    <p className="text-xs text-text-muted">Снимите отключённые или отсутствующие теги перед сохранением.</p>
                    {unavailableTags.map((tag) => (
                      <div key={tag.value} className="flex items-center justify-between gap-2 rounded-lg border border-border-light p-2 dark:border-border-dark">
                        <span className="min-w-0 break-words text-sm">{tag.name} <span className="text-xs text-text-muted">({tag.reason})</span></span>
                        <Button variant="secondary" size="sm" disabled={!tagsReady || tagsMutation.isPending}
                          className="shrink-0" aria-label={`Снять тег «${tag.name}»`}
                          onClick={() => handleTagChange(selectedTagSlugs.filter((slug) => slug !== tag.value))}>Снять</Button>
                      </div>
                    ))}
                  </div>
                )}
                <p className="mt-3 text-xs text-text-muted">Можно выбрать до {MAX_SHOP_TAGS} тегов.</p>
                {!creating && tagsDirty && <UnsavedHint />}
                {!creating && <Button variant={tagsDirty ? 'primary' : 'secondary'} size="sm" className="mt-3 min-h-11 w-full sm:min-h-9 sm:w-auto" loading={tagsMutation.isPending} disabled={!tagsDirty || unavailableTags.length > 0} onClick={() => tagsMutation.mutate(selectedTagSlugs)}>Сохранить теги</Button>}
              </EditorSection>
            </Card>
          </div>
        </div>
      </section>

      {shop && <>
      <section id={panelId('photos')} role="tabpanel" aria-labelledby={tabId('photos')} hidden={activeTab !== 'photos'}>
        <ShopPhotoSources key={id} shopId={id} active={activeTab === 'photos'}>
        <PhotoOrderEditor photos={shop.photos} isSaving={photoOrderMutation.isPending} isUploading={photoAddMutation.isPending} isDeleting={photoDeleteMutation.isPending}
          onSave={photoIds => photoOrderMutation.mutateAsync(photoIds)} onAddFiles={files => photoAddMutation.mutateAsync(files)} onDelete={photoIds => photoDeleteMutation.mutateAsync(photoIds)} />
        </ShopPhotoSources>
      </section>
      <section id={panelId('menu')} role="tabpanel" aria-labelledby={tabId('menu')} hidden={activeTab !== 'menu'}>
        <div className="space-y-3">
          {menuError && <LoadError message={shopMenu !== undefined
            ? 'Не удалось обновить меню. Показаны последние загруженные данные.'
            : 'Не удалось загрузить меню.'} onRetry={() => void refetchMenu()} retrying={menuFetching} />}
          {shopMenu === undefined && !menuError && <Card role="status" className="p-4 text-sm text-text-muted sm:p-5">Загрузка меню…</Card>}
          {shopMenu !== undefined && <Card className="p-4 sm:p-5">
            <MenuEditor active={activeTab === 'menu'} compact menu={shopMenu?.menu ?? null} unmatched={shopMenu?.unmatched}
              onDeletePhoto={async photoId => {
                const queryKey = ['admin', 'published-shop-menu', id];
                await qc.cancelQueries({ queryKey });
                const response = await deletePublishedShopMenuPhotos(id, [photoId]);
                qc.setQueryData(queryKey, response.data);
              }}
              onAttach={async photos => { await attachPublishedShopMenuPhotos(id, { photos }); await qc.invalidateQueries({ queryKey: ['admin', 'published-shop-menu', id] }); }}
              onParse={async () => { await parsePublishedShopMenu(id); await qc.invalidateQueries({ queryKey: ['admin', 'published-shop-menu', id] }); }}
              onSave={async body => {
                await updatePublishedShopMenu(id, body);
                await Promise.all([
                  qc.invalidateQueries({ queryKey: ['admin', 'published-shop-menu', id] }),
                  body.applySuggestedPriceRange ? qc.invalidateQueries({ queryKey: ['admin', 'published-shop', id] }) : Promise.resolve(),
                ]);
              }} />
          </Card>}
        </div>
      </section>
      <section id={panelId('shelf')} role="tabpanel" aria-labelledby={tabId('shelf')} hidden={activeTab !== 'shelf'}>
        <AdminCoffeeShelfEditor key={id} shopId={id} active={activeTab === 'shelf'} />
      </section>
      <section id={panelId('management')} role="tabpanel" aria-labelledby={tabId('management')} hidden={activeTab !== 'management'}>
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
          <Card className="space-y-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="text-sm font-semibold">Видимость в приложении</h3><p className="mt-1 text-sm text-text-muted">{shop.isHidden ? 'Скрыта из поиска и карты' : 'Показывается в поиске и на карте'}</p></div>
              <Button variant={shop.isHidden ? 'success' : 'secondary'} size="sm" loading={visibilityMutation.isPending} className="min-h-11 sm:min-h-9" onClick={() => shop.isHidden ? visibilityMutation.mutate(false) : setConfirmAction('hide')}>{shop.isHidden ? 'Показать в приложении' : 'Скрыть из приложения'}</Button>
            </div>
            <EditorSection title="Служебные данные">
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-text-muted">ID кофейни</dt><dd className="mt-1 break-all font-mono text-xs">{shop.id}</dd></div>
                <div><dt className="text-xs text-text-muted">Заполненность</dt><dd className="mt-1">{shop.dataCompletenessScore}%</dd></div>
                <div><dt className="text-xs text-text-muted">Создана</dt><dd className="mt-1">{new Date(shop.createdAtUtc).toLocaleDateString('ru')}</dd></div>
                <div><dt className="text-xs text-text-muted">Рабочий статус</dt><dd className="mt-1">{COFFEE_SHOP_STATUS_LABELS[shop.status]}</dd></div>
              </dl>
            </EditorSection>
            {moderationId && <EditorSection title="Исходная заявка и автор">
              {submission.isError ? <LoadError message="Не удалось загрузить заявку." onRetry={() => void submission.refetch()} retrying={submission.isFetching} /> : submission.data ? <div className="space-y-4"><ShopSubmissionInfo shop={submission.data} showAuthorProfile={activeTab === 'management'} /><PhotoGallery photos={submission.data.photos ?? []} /></div> : <p role="status" className="text-sm text-text-muted">Загрузка заявки…</p>}
            </EditorSection>}
          </Card>
          <BusinessOwnerPanel key={id} businessType="CoffeeShop" businessId={id} currentOwnerUserId={shop.ownerUserId} />
        </div>
      </section>
      </>}
      <ConfirmDialog isOpen={confirmAction === 'hide'} title="Скрыть кофейню?" message="Кофейня пропадёт из поиска и с карты приложения, пока её снова не покажут."
        confirmLabel="Скрыть" variant="danger" onConfirm={async () => { await visibilityMutation.mutateAsync(true).catch(() => undefined); setConfirmAction(null); }} onCancel={() => setConfirmAction(null)} />
    </div>
  );
};
