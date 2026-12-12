import { useEffect, useId, useState } from 'react';
import { Controller, useForm, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Filter, LocateFixed } from "../../sf/icons";
import { getShopTags } from '../../api/catalogs';
import { COFFEE_SHOP_STATUS_OPTIONS } from '../../constants/coffeeShopStatus';
import { COFFEE_WAVE_OPTIONS } from '../../constants/coffeeWave';
import { useCatalogs } from '../../hooks/useCatalogs';
import {
  countShopListFilters, emptyShopListFilters, filtersForMode, shopListFilterSchema,
  type ShopListFilterMode, type ShopListFilterValues,
} from '../../types/shopListFilters';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { NativeSelect } from '../ui/NativeSelect';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '../ui/Dialog';

interface ShopListFiltersProps {
  mode: ShopListFilterMode;
  value: ShopListFilterValues;
  onApply: (value: ShopListFilterValues) => void;
  onReset: () => void;
  disabled?: boolean;
}

type Form = UseFormReturn<ShopListFilterValues>;
type NumericFieldName = 'minCompleteness' | 'minRating' | 'latitude' | 'longitude' | 'radiusKm';
type ChoiceFieldName = 'cityId' | 'type' | 'coffeeWave' | 'status' | 'priceRange' | 'isOpen' | 'isNew' | 'hasPhotos' | 'isHidden' | 'importedFromFile';
type CatalogFieldName = 'equipmentIds' | 'beanIds' | 'roasterIds' | 'brewMethodIds' | 'tagIds';
type Option = { id: string; name: string };

const fieldLabel = 'block text-xs font-medium text-text-muted dark:text-stone-400';
const errorClass = 'text-xs text-red-600 dark:text-red-400';
const booleanOptions = [{ value: '', label: 'Все' }, { value: 'true', label: 'Да' }, { value: 'false', label: 'Нет' }];

function ChoiceField({ form, name, label, options }: { form: Form; name: ChoiceFieldName; label: string; options: { value: string; label: string }[] }) {
  const id = useId();
  return <div className="min-w-0 space-y-1.5">
    <label htmlFor={id} className={fieldLabel}>{label}</label>
    <NativeSelect id={id} className="h-11" {...form.register(name)}>{options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</NativeSelect>
  </div>;
}

function NumberField({ form, name, label, min, max, step = 'any', placeholder }: {
  form: Form; name: NumericFieldName; label: string; min: number; max: number; step?: string; placeholder?: string;
}) {
  const id = useId();
  const error = form.formState.errors[name];
  return <div className="min-w-0 space-y-1.5">
    <label htmlFor={id} className={fieldLabel}>{label}</label>
    <Input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} placeholder={placeholder}
      className="h-11" aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} {...form.register(name)} />
    {error && <p id={`${id}-error`} role="alert" className={errorClass}>{error.message}</p>}
  </div>;
}

function CatalogOptions({ label, items, selected, onChange, error }: {
  label: string; items: Option[]; selected: string[]; onChange: (value: string[]) => void; error?: string;
}) {
  const id = useId();
  const [query, setQuery] = useState('');
  const needle = query.trim().toLocaleLowerCase('ru');
  const visible = items.filter(item => item.name.toLocaleLowerCase('ru').includes(needle));
  return <fieldset className="min-w-0 space-y-2">
    <legend className="mb-1 text-sm font-medium text-text-main dark:text-white">{label}</legend>
    <div className="flex items-center justify-between gap-2 text-xs text-text-muted dark:text-stone-400">
      <span>Выбрано: {selected.length}</span>
      {selected.length > 0 && <button type="button" className="min-h-8 rounded px-2 hover:text-text-main dark:hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={() => onChange([])} aria-label={`Очистить: ${label}`}>Очистить</button>}
    </div>
    <label htmlFor={`${id}-search`} className="sr-only">Поиск: {label}</label>
    <Input id={`${id}-search`} type="search" value={query} className="h-11" placeholder="Поиск по списку…"
      onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
    <div className="max-h-44 overflow-y-auto rounded-lg border border-border-light dark:border-border-dark">
      {visible.length ? visible.map(item => <label key={item.id} className="flex min-h-11 cursor-pointer items-center gap-2 border-b border-border-light px-3 py-2 text-sm last:border-0 hover:bg-stone-50 dark:border-border-dark dark:hover:bg-white/5">
        <Input type="checkbox" checked={selected.includes(item.id)} onChange={() => onChange(selected.includes(item.id) ? selected.filter(value => value !== item.id) : [...selected, item.id])} />
        <span className="min-w-0 break-words">{item.name}</span>
      </label>) : <p className="px-3 py-4 text-xs text-text-muted dark:text-stone-400">Ничего не найдено</p>}
    </div>
    {error && <p role="alert" className={errorClass}>{error}</p>}
  </fieldset>;
}

function FilterFields({ mode, form }: { mode: ShopListFilterMode; form: Form }) {
  const catalogs = useCatalogs();
  const tags = useQuery({ queryKey: ['catalogs', 'shop-tags'], queryFn: getShopTags, enabled: mode === 'published', staleTime: 300_000 });
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const city = form.watch('cityId');
  const cityOptions = [{ value: '', label: 'Все города' }, ...(catalogs.data?.cities ?? []).map(item => ({ value: item.id, label: item.name }))];
  if (city && !cityOptions.some(option => option.value === city)) cityOptions.push({ value: city, label: 'Сохранённый город' });

  const locate = () => {
    setLocationError('');
    if (!navigator.geolocation) { setLocationError('Геолокация недоступна. Укажите координаты вручную.'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(position => {
      form.setValue('latitude', String(Number(position.coords.latitude.toFixed(6))), { shouldDirty: true });
      form.setValue('longitude', String(Number(position.coords.longitude.toFixed(6))), { shouldDirty: true });
      if (!form.getValues('radiusKm')) form.setValue('radiusKm', '3', { shouldDirty: true });
      void form.trigger(['latitude', 'longitude', 'radiusKm']);
      setLocating(false);
    }, () => {
      setLocating(false);
      setLocationError('Не удалось получить местоположение. Укажите координаты вручную или разрешите доступ в браузере.');
    }, { timeout: 10_000, maximumAge: 60_000 });
  };

  const catalogField = (name: CatalogFieldName, label: string, items: Option[]) => <Controller key={name} name={name} control={form.control}
    render={({ field, fieldState }) => <CatalogOptions label={label} items={items} selected={field.value} onChange={field.onChange} error={fieldState.error?.message} />} />;

  return <>
    {(catalogs.isLoading || mode === 'published' && tags.isLoading) && <p role="status" className="text-sm text-text-muted dark:text-stone-400">Загружаем справочники…</p>}
    {(catalogs.isError || mode === 'published' && tags.isError) && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-red-600 dark:text-red-400">
      <p>Не удалось загрузить часть справочников. Выбранные фильтры сохранены.</p>
      <Button type="button" variant="secondary" size="sm" onClick={() => { void catalogs.refetch(); if (mode === 'published') void tags.refetch(); }}>Повторить загрузку</Button>
    </div>}
    <fieldset className="space-y-4">
      <legend className="mb-3 text-sm font-semibold text-text-main dark:text-white">Кофейня</legend>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <ChoiceField form={form} name="cityId" label="Город" options={cityOptions} />
        {mode === 'published'
          ? <ChoiceField form={form} name="status" label="Рабочий статус" options={[{ value: '', label: 'Любой статус' }, ...COFFEE_SHOP_STATUS_OPTIONS]} />
          : <ChoiceField form={form} name="type" label="Тип заведения" options={[{ value: '', label: 'Любой тип' }, { value: 'Specialty', label: 'Specialty' }, { value: 'CoffeeBar', label: 'Кофейня' }, { value: 'Cafe', label: 'Кафе' }]} />}
        <ChoiceField form={form} name="priceRange" label="Ценовая категория" options={[{ value: '', label: 'Любая цена' }, { value: 'Cheap', label: 'Недорого' }, { value: 'Moderate', label: 'Средняя' }, { value: 'Expensive', label: 'Дорого' }]} />
        <ChoiceField form={form} name="coffeeWave" label="Кофейная волна" options={[{ value: '', label: 'Все волны' }, ...COFFEE_WAVE_OPTIONS]} />
        <ChoiceField form={form} name="isOpen" label="Открыто сейчас" options={booleanOptions} />
        <ChoiceField form={form} name="isNew" label={mode === 'published' ? 'Пометка «Новая»' : 'Новые за 30 дней'} options={booleanOptions} />
        <ChoiceField form={form} name="hasPhotos" label="Есть фотографии" options={booleanOptions} />
        <NumberField form={form} name="minCompleteness" label="Минимальная заполненность, %" min={0} max={100} step="1" placeholder="Любая" />
        {mode === 'published' && <>
          <NumberField form={form} name="minRating" label="Минимальный рейтинг" min={0} max={5} step="0.1" placeholder="Любой" />
          <ChoiceField form={form} name="isHidden" label="Скрытие из приложения" options={[{ value: '', label: 'Все кофейни' }, { value: 'false', label: 'Не скрытые' }, { value: 'true', label: 'Скрытые' }]} />
          <ChoiceField form={form} name="importedFromFile" label="Внешний импорт" options={booleanOptions} />
        </>}
      </div>
      {mode === 'published' && <div className="flex flex-wrap gap-x-6 gap-y-2">
        <label className="flex min-h-11 items-center gap-2 text-sm"><Input type="checkbox" {...form.register('visitedOnly')} />Посещённые мной</label>
        <label className="flex min-h-11 items-center gap-2 text-sm"><Input type="checkbox" {...form.register('favoritesOnly')} />Мои избранные</label>
      </div>}
    </fieldset>
    <fieldset className="space-y-3 border-t border-border-light pt-5 dark:border-border-dark">
      <legend className="pr-2 text-sm font-semibold text-text-main dark:text-white">Рядом с точкой</legend>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <NumberField form={form} name="latitude" label="Широта" min={-90} max={90} placeholder="Например, 53.9" />
        <NumberField form={form} name="longitude" label="Долгота" min={-180} max={180} placeholder="Например, 27.56" />
        <NumberField form={form} name="radiusKm" label="Радиус, км" min={0} max={100} placeholder="Без ограничения" />
      </div>
      <Button type="button" variant="secondary" className="min-h-11 w-full sm:w-auto" loading={locating} onClick={locate}><LocateFixed className="h-4 w-4" aria-hidden />Моё местоположение</Button>
      {locationError && <p role="alert" className={errorClass}>{locationError}</p>}
    </fieldset>
    <div className="grid grid-cols-1 gap-6 border-t border-border-light pt-5 dark:border-border-dark sm:grid-cols-2 xl:grid-cols-3">
      {catalogField('roasterIds', 'Обжарщики', catalogs.data?.roasters ?? [])}
      {catalogField('beanIds', 'Зерно', catalogs.data?.beans ?? [])}
      {catalogField('equipmentIds', 'Оборудование', catalogs.data?.equipments ?? [])}
      {catalogField('brewMethodIds', 'Способы приготовления', catalogs.data?.brewMethods ?? [])}
      {mode === 'published' && catalogField('tagIds', 'Теги и удобства', tags.data?.data ?? [])}
    </div>
  </>;
}

export function ShopListFilters({ mode, value, onApply, onReset, disabled = false }: ShopListFiltersProps) {
  const [open, setOpen] = useState(false);
  const canonicalValue = JSON.stringify(filtersForMode(value, mode));
  const form = useForm<ShopListFilterValues>({ resolver: zodResolver(shopListFilterSchema), defaultValues: filtersForMode(value, mode) });
  const { reset } = form;
  useEffect(() => { reset(JSON.parse(canonicalValue) as ShopListFilterValues); }, [canonicalValue, reset]);
  const count = countShopListFilters(value, mode);
  return <Dialog open={open} onOpenChange={next => {
    if (next) reset(JSON.parse(canonicalValue) as ShopListFilterValues);
    setOpen(next);
  }}>
    <DialogTrigger asChild>
      <Button type="button" variant="secondary" className="min-h-11 shrink-0 sm:min-h-9" disabled={disabled}>
        <Filter className="h-4 w-4" aria-hidden />
        Фильтры
        {count > 0 && <span aria-label={`Применено фильтров: ${count}`} className="rounded-full bg-primary/20 px-2 py-0.5 text-xs tabular-nums">{count}</span>}
      </Button>
    </DialogTrigger>
    <DialogContent className="flex max-h-[90dvh] max-w-5xl flex-col gap-0 overflow-hidden p-0">
      <DialogHeader className="shrink-0 border-b border-border-light px-4 py-4 pr-16 text-left dark:border-border-dark sm:px-6 sm:pr-16">
        <DialogTitle>Фильтры кофеен</DialogTitle>
        <DialogDescription>Укажите условия поиска. {mode === 'published' ? 'Тип заведения' : 'Статус'} и текст поиска сохранятся.</DialogDescription>
      </DialogHeader>
      <form noValidate aria-label="Фильтры кофеен" className="flex min-h-0 flex-1 flex-col overflow-hidden"
        onSubmit={form.handleSubmit(values => {
          onApply(filtersForMode(values, mode));
          setOpen(false);
        })}>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <fieldset disabled={disabled} className="min-w-0 space-y-6 px-4 py-5 sm:px-6">
            <FilterFields mode={mode} form={form} />
          </fieldset>
        </div>
        <div className="relative z-10 flex shrink-0 flex-col gap-2 border-t border-border-light bg-white px-4 py-3 dark:border-border-dark dark:bg-surface-dark sm:flex-row sm:items-center sm:px-6">
          <Button type="button" disabled={disabled} variant="ghost" className="min-h-11 sm:mr-auto" onClick={() => {
            reset({ ...emptyShopListFilters });
            onReset();
            setOpen(false);
          }}>Сбросить фильтры</Button>
          <DialogClose asChild><Button type="button" variant="secondary" className="min-h-11">Отмена</Button></DialogClose>
          <Button type="submit" disabled={disabled} className="order-first min-h-11 sm:order-none">Применить фильтры</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

export default ShopListFilters;
