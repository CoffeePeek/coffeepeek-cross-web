import { useFormContext, useWatch } from 'react-hook-form';
import type { CatalogCity } from '../../api/catalogs';
import type { EditorialFormValues } from '../../utils/editorialCollections';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';
import { NativeSelect } from '../ui/NativeSelect';
import { Textarea } from '../ui/Textarea';

export function EditorialMetadataFields({ cities, disabled }: { cities: CatalogCity[]; disabled: boolean }) {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<EditorialFormValues>();
  const scope = useWatch({ control, name: 'scope' });
  return (
    <Card className="space-y-4 p-5">
      <h2 className="font-display text-lg font-semibold">О подборке</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Название · RU *
          <Input
            {...register('titleRu')}
            maxLength={100}
            disabled={disabled}
            aria-invalid={!!errors.titleRu}
          />
          {errors.titleRu && (
            <span role="alert" className="text-red-700 dark:text-red-300">
              {errors.titleRu.message}
            </span>
          )}
        </label>
        <label className="grid gap-1 text-sm">
          Название · BE (необязательно)
          <Input {...register('titleBe')} maxLength={100} disabled={disabled} />
          {errors.titleBe && (
            <span role="alert" className="text-red-700 dark:text-red-300">
              {errors.titleBe.message}
            </span>
          )}
        </label>
        <label className="grid gap-1 text-sm">
          Описание · RU
          <Textarea {...register('descriptionRu')} maxLength={1000} rows={3} disabled={disabled} />
          {errors.descriptionRu && <span role="alert">{errors.descriptionRu.message}</span>}
        </label>
        <label className="grid gap-1 text-sm">
          Описание · BE (необязательно)
          <Textarea {...register('descriptionBe')} maxLength={1000} rows={3} disabled={disabled} />
          {errors.descriptionBe && <span role="alert">{errors.descriptionBe.message}</span>}
        </label>
        <label className="grid gap-1 text-sm">
          География
          <NativeSelect {...register('scope')} disabled={disabled}>
            <option value="Global">Для всех городов</option>
            <option value="City">Для города</option>
          </NativeSelect>
        </label>
        {scope === 'City' && (
          <label className="grid gap-1 text-sm">
            Город *
            <NativeSelect {...register('cityId')} disabled={disabled} aria-invalid={!!errors.cityId}>
              <option value="">Выберите город</option>
              {cities.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}
                </option>
              ))}
            </NativeSelect>
            {errors.cityId && (
              <span role="alert" className="text-red-700 dark:text-red-300">
                {errors.cityId.message}
              </span>
            )}
          </label>
        )}
        <label className="grid gap-1 text-sm">
          Приоритет показа
          <Input
            {...register('sortOrder', { valueAsNumber: true })}
            type="number"
            min={0}
            max={100000}
            step={1}
            disabled={disabled}
          />
          {errors.sortOrder && <span role="alert">{errors.sortOrder.message}</span>}
        </label>
      </div>
      <p className="text-sm text-text-muted dark:text-stone-400">
        Меньшее число — выше в списке.{' '}
        {scope === 'Global'
          ? 'Приоритет общей подборки действует во всех городах; её состав показывается целиком.'
          : 'В городской подборке должны быть кофейни выбранного города.'}
      </p>
      <p className="text-sm text-text-muted dark:text-stone-400">Если перевод BE не заполнен, используется текст RU.</p>
    </Card>
  );
}
