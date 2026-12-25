import { Input } from '@/src/components/ui/Input';
import { NativeSelect } from '@/src/components/ui/NativeSelect';
import { Textarea } from '@/src/components/ui/Textarea';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  attachOwnerShopPhotos,
  deleteOwnerShopPhotos,
  getOwnerShopById,
  getOwnerShopCatalogs,
  reorderOwnerShopPhotos,
  updateOwnerShop,
} from '../api/owner';
import { AdminShopSchedule } from '../api/admin';
import { uploadShopPhotoFiles } from '../api/photos';
import { getErrorMessage } from '../utils/errors';
import { useToast } from '../contexts/ToastContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { LoadError } from '../components/ui/LoadError';
import { PhotoOrderEditor } from '../components/PhotoOrderEditor';
import { ScheduleEditor, getDefaultSchedules } from '../components/moderation/ScheduleEditor';
import { CatalogMultiSelect } from '../components/moderation/CatalogMultiSelect';
import {
  COFFEE_SHOP_STATUS_HINTS,
  COFFEE_SHOP_STATUS_LABELS,
  coffeeShopStatusBadgeVariant,
} from '../constants/coffeeShopStatus';
import {
  latitudeField,
  longitudeField,
  parseOptionalNumber,
  publishedContactShape,
  validateSchedules,
} from '../utils/shopForm';

const schema = z.object({
  name: z.string().min(1, 'Обязательное поле'),
  description: z.string().optional(),
  ...publishedContactShape,
  cityId: z.string().optional(),
  address: z.string().optional(),
  latitude: latitudeField,
  longitude: longitudeField,
});

type FormData = z.infer<typeof schema>;

export const OwnerShopEditPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const { data: catalogs, isLoading: catalogsLoading, isError: catalogsError, isFetching: catalogsFetching, refetch: refetchCatalogs } = useQuery({
    queryKey: ['owner', 'shop-catalogs', id],
    queryFn: () => getOwnerShopCatalogs(id!).then((r) => r.data),
    enabled: !!id,
    staleTime: 5 * 60 * 1000,
  });
  const [schedules, setSchedules] = useState<AdminShopSchedule[]>(getDefaultSchedules());
  const [equipmentIds, setEquipmentIds] = useState<string[]>([]);
  const [beanIds, setBeanIds] = useState<string[]>([]);
  const [roasterIds, setRoasterIds] = useState<string[]>([]);
  const [brewMethodIds, setBrewMethodIds] = useState<string[]>([]);
  const [schedulesTouched, setSchedulesTouched] = useState(false);
  const [hadSchedules, setHadSchedules] = useState(false);
  const initializedShopId = useRef<string | null>(null);

  const { data: shop, isError, isFetching, refetch } = useQuery({
    queryKey: ['owner', 'shop', id],
    queryFn: () => getOwnerShopById(id!).then((r) => r.data),
    enabled: !!id,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  // Initialize once per shop: photo refetches must not wipe unsaved form edits.
  useEffect(() => {
    if (!shop || initializedShopId.current === shop.id) return;
    initializedShopId.current = shop.id;
    reset({
      name: shop.name,
      description: shop.description ?? '',
      phoneNumber: shop.contacts?.phoneNumber ?? '',
      email: shop.contacts?.email ?? '',
      siteLink: shop.contacts?.siteLink ?? '',
      instagramLink: shop.contacts?.instagramLink ?? '',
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
    });
    setHadSchedules(Boolean(shop.schedules?.length));
    setSchedules(shop.schedules?.length ? shop.schedules : getDefaultSchedules());
    setSchedulesTouched(false);
    setEquipmentIds(shop.equipmentIds ?? []);
    setBeanIds(shop.beanIds ?? []);
    setRoasterIds(shop.roasterIds ?? []);
    setBrewMethodIds(shop.brewMethodIds ?? []);
  }, [shop, reset]);

  const sendSchedules = schedulesTouched || hadSchedules;

  const saveMutation = useMutation({
    mutationFn: (data: FormData) =>
      updateOwnerShop(id!, {
        name: data.name,
        description: data.description || null,
        phoneNumber: data.phoneNumber || null,
        email: data.email || null,
        siteLink: data.siteLink || null,
        instagramLink: data.instagramLink || null,
        location: {
          cityId: data.cityId || undefined,
          address: data.address || undefined,
          latitude: parseOptionalNumber(data.latitude),
          longitude: parseOptionalNumber(data.longitude),
        },
        // Don't publish template hours for a shop that never had a schedule.
        schedules: sendSchedules ? schedules : undefined,
        catalogs: {
          equipmentIds,
          beanIds,
          roasterIds,
          brewMethodIds,
        },
      }),
    onSuccess: (response) => {
      if (sendSchedules) setHadSchedules(true);
      showToast('Изменения сохранены', 'success');
      qc.setQueryData(['owner', 'shop', id], response.data);
      qc.invalidateQueries({ queryKey: ['owner'] });
    },
    onError: (err: unknown) => showToast(getErrorMessage(err, 'Ошибка'), 'error'),
  });

  const photoOrderMutation = useMutation({
    mutationFn: (photoIds: string[]) => reorderOwnerShopPhotos(id!, photoIds),
    onSuccess: (response) => {
      qc.setQueryData(['owner', 'shop', id], response.data);
      qc.invalidateQueries({ queryKey: ['owner', 'shops'] });
      showToast('Порядок фотографий сохранён', 'success');
    },
    onError: (err: unknown) => showToast(getErrorMessage(err, 'Не удалось сохранить порядок фотографий'), 'error'),
  });

  const photoAddMutation = useMutation({
    mutationFn: async (files: File[]) => {
      const uploaded = await uploadShopPhotoFiles(files);
      return attachOwnerShopPhotos(id!, { photos: uploaded });
    },
    onSuccess: (response) => {
      qc.setQueryData(['owner', 'shop', id], response.data);
      showToast('Фото добавлены', 'success');
    },
    onError: (err: unknown) => showToast(getErrorMessage(err, 'Не удалось добавить фото'), 'error'),
  });

  const photoDeleteMutation = useMutation({
    mutationFn: (photoIds: string[]) => deleteOwnerShopPhotos(id!, { photoIds }),
    onSuccess: (response) => {
      qc.setQueryData(['owner', 'shop', id], response.data);
      showToast('Фото удалены', 'success');
    },
    onError: (err: unknown) => showToast(getErrorMessage(err, 'Не удалось удалить фото'), 'error'),
  });
  if (isError && !shop) {
    return (
      <div className="w-full min-w-0 space-y-4">
        <LoadError message="Кофейня недоступна: её нет в вашем аккаунте или сервер не ответил." onRetry={() => void refetch()} retrying={isFetching} />
        <Button asChild variant="ghost" size="sm"><Link to="/my-shops">← Мои кофейни</Link></Button>
      </div>
    );
  }
  if (!shop) {
    return (
      <div className="w-full min-w-0 space-y-4">
        <div className="h-8 w-48 bg-gray-100 dark:bg-white/5 rounded animate-pulse" />
        <div className="h-64 bg-gray-100 dark:bg-white/5 rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5 w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-start gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/my-shops')} className="self-start min-h-[44px] sm:min-h-0">
          ← Назад
        </Button>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-text-main dark:text-white font-display">{shop.name}</h2>
          <div className="mt-1">
            <Badge variant={coffeeShopStatusBadgeVariant(shop.status)}>
              {COFFEE_SHOP_STATUS_LABELS[shop.status]}
            </Badge>
            <p className="text-xs text-text-muted dark:text-stone-400 font-body mt-1">
              {COFFEE_SHOP_STATUS_HINTS[shop.status]}
            </p>
          </div>
        </div>
      </div>

      <Card className="p-6">
        <form
          onSubmit={handleSubmit(async (data) => {
            const scheduleError = sendSchedules ? validateSchedules(schedules) : null;
            if (scheduleError) {
              showToast(scheduleError, 'error');
              return;
            }
            // The mutation reports its own errors.
            await saveMutation.mutateAsync(data).catch(() => undefined);
          })}
          className="space-y-5"
        >
          <div>
            <label htmlFor="owner-shop-name" className="block text-xs font-medium text-text-muted dark:text-stone-400 mb-1.5 font-body">Название</label>
            <Input id="owner-shop-name" {...register('name')} />
            {errors.name && <p className="text-red-400 text-xs mt-1">{errors.name.message}</p>}
          </div>

          <div>
            <label htmlFor="owner-shop-description" className="block text-xs font-medium text-text-muted dark:text-stone-400 mb-1.5 font-body">Описание</label>
            <Textarea id="owner-shop-description" {...register('description')} rows={3} className="resize-none" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="owner-shop-phoneNumber" className="block text-xs font-medium text-text-muted dark:text-stone-400 mb-1.5 font-body">Телефон</label>
              <Input id="owner-shop-phoneNumber" {...register('phoneNumber')} />
            </div>
            <div>
              <label htmlFor="owner-shop-email" className="block text-xs font-medium text-text-muted dark:text-stone-400 mb-1.5 font-body">Email</label>
              <Input id="owner-shop-email" {...register('email')} />
              {errors.email && <p className="text-red-400 text-xs mt-1">{errors.email.message}</p>}
            </div>
            <div>
              <label htmlFor="owner-shop-siteLink" className="block text-xs font-medium text-text-muted dark:text-stone-400 mb-1.5 font-body">Сайт</label>
              <Input id="owner-shop-siteLink" {...register('siteLink')} />
              {errors.siteLink && <p className="text-red-400 text-xs mt-1">{errors.siteLink.message}</p>}
            </div>
            <div>
              <label htmlFor="owner-shop-instagramLink" className="block text-xs font-medium text-text-muted dark:text-stone-400 mb-1.5 font-body">Instagram</label>
              <Input id="owner-shop-instagramLink" {...register('instagramLink')} />
              {errors.instagramLink && <p className="text-red-400 text-xs mt-1">{errors.instagramLink.message}</p>}
            </div>
          </div>

          <div className="border-t border-border-light dark:border-border-dark pt-4 space-y-4">
            <h3 className="text-sm font-semibold text-text-main dark:text-white font-display">Адрес</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="owner-shop-cityId" className="block text-xs font-medium text-text-muted dark:text-stone-400 mb-1.5 font-body">Город</label>
                <NativeSelect key={catalogs ? 'ready' : 'loading'} id="owner-shop-cityId" {...register('cityId')}>
                  <option value="">Выберите город</option>
                  {(catalogs?.cities ?? []).map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="owner-shop-address" className="block text-xs font-medium text-text-muted dark:text-stone-400 mb-1.5 font-body">Адрес</label>
                <Input id="owner-shop-address" {...register('address')} />
              </div>
              <div>
                <label htmlFor="owner-shop-latitude" className="block text-xs font-medium text-text-muted dark:text-stone-400 mb-1.5 font-body">Широта</label>
                <Input id="owner-shop-latitude" {...register('latitude')} />
                {errors.latitude && <p className="text-red-400 text-xs mt-1">{errors.latitude.message}</p>}
              </div>
              <div>
                <label htmlFor="owner-shop-longitude" className="block text-xs font-medium text-text-muted dark:text-stone-400 mb-1.5 font-body">Долгота</label>
                <Input id="owner-shop-longitude" {...register('longitude')} />
                {errors.longitude && <p className="text-red-400 text-xs mt-1">{errors.longitude.message}</p>}
              </div>
            </div>
          </div>

          <div className="border-t border-border-light dark:border-border-dark pt-4 space-y-3">
            <h3 className="text-sm font-semibold text-text-main dark:text-white font-display">Расписание</h3>
            <ScheduleEditor
              value={schedules}
              onChange={(next) => {
                setSchedules(next);
                setSchedulesTouched(true);
              }}
            />
          </div>

          <div className="border-t border-border-light dark:border-border-dark pt-4 space-y-3">
            <h3 className="text-sm font-semibold text-text-main dark:text-white font-display">Каталоги</h3>
            {catalogsError ? (
              <LoadError message="Не удалось загрузить справочники. Выбранные значения сохранены." onRetry={() => void refetchCatalogs()} retrying={catalogsFetching} />
            ) : catalogsLoading ? (
              <p className="text-sm text-text-muted dark:text-stone-400 font-body">Загрузка…</p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <CatalogMultiSelect
                  label="Оборудование"
                  items={(catalogs?.equipments ?? []).map((item) => ({
                    id: item.id,
                    name: item.name,
                    subtitle: [item.brand, item.model].filter(Boolean).join(' '),
                  }))}
                  selectedIds={equipmentIds}
                  onChange={setEquipmentIds}
                />
                <CatalogMultiSelect
                  label="Зёрна"
                  items={(catalogs?.beans ?? []).map((item) => ({ id: item.id, name: item.name }))}
                  selectedIds={beanIds}
                  onChange={setBeanIds}
                />
                <CatalogMultiSelect
                  label="Обжарщики"
                  items={(catalogs?.roasters ?? []).map((item) => ({ id: item.id, name: item.name }))}
                  selectedIds={roasterIds}
                  onChange={setRoasterIds}
                />
                <CatalogMultiSelect
                  label="Методы"
                  items={(catalogs?.brewMethods ?? []).map((item) => ({ id: item.id, name: item.name }))}
                  selectedIds={brewMethodIds}
                  onChange={setBrewMethodIds}
                />
              </div>
            )}
          </div>

          <Button type="submit" variant="primary" loading={isSubmitting || saveMutation.isPending} className="w-full sm:w-auto min-h-[44px] sm:min-h-0">
            Сохранить
          </Button>
        </form>
      </Card>

      <PhotoOrderEditor
        photos={shop.photos}
        isSaving={photoOrderMutation.isPending}
        isUploading={photoAddMutation.isPending}
        isDeleting={photoDeleteMutation.isPending}
        onSave={(photoIds) => photoOrderMutation.mutateAsync(photoIds)}
        onAddFiles={(files) => photoAddMutation.mutateAsync(files)}
        onDelete={(photoIds) => photoDeleteMutation.mutateAsync(photoIds)}
      />
    </div>
  );
};
