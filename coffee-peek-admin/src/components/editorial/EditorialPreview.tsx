import { useState } from 'react';
import type { EditorialCover, EditorialRevision } from '../../api/editorialCollections';
import {
  editorialFormFromRevision,
  editorialShopAvailable,
  type EditorialFormValues,
} from '../../utils/editorialCollections';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EditorialCoverImage } from './EditorialCoverImage';

const shopPlural = new Intl.PluralRules('ru');
const shopWords: Record<string, string> = { one: 'кофейня', few: 'кофейни', many: 'кофеен', other: 'кофеен' };

interface Props {
  form: EditorialFormValues;
  cover?: EditorialCover | null;
  localUrl?: string;
  cities: { id: string; name: string }[];
  published?: EditorialRevision | null;
  status?: string;
  draftMode?: 'local' | 'saved';
}
export function EditorialPreview({
  form,
  cover,
  localUrl,
  cities,
  published,
  status,
  draftMode = 'local',
}: Props) {
  const [version, setVersion] = useState<'draft' | 'published'>('draft');
  const [locale, setLocale] = useState<'ru' | 'be'>('ru');
  const shown = version === 'published' && published ? editorialFormFromRevision(published) : form;
  const shownCover = version === 'published' ? published?.cover : cover;
  const title = locale === 'be' ? shown.titleBe.trim() || shown.titleRu : shown.titleRu;
  const description =
    locale === 'be' ? shown.descriptionBe.trim() || shown.descriptionRu : shown.descriptionRu;
  const city =
    shown.scope === 'Global'
      ? 'Все города'
      : cities.find((value) => value.id === shown.cityId)?.name || 'Город не выбран';
  const items = shown.items.filter((item) => editorialShopAvailable(item, shown));
  return (
    <Card className="space-y-4 p-5">
      <h2 className="font-display text-lg font-semibold">Предпросмотр</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Версия предпросмотра">
        <Button
          size="sm"
          variant={version === 'draft' ? 'primary' : 'secondary'}
          aria-pressed={version === 'draft'}
          onClick={() => setVersion('draft')}
        >
          Рабочая копия
        </Button>
        <Button
          size="sm"
          variant={version === 'published' ? 'primary' : 'secondary'}
          aria-pressed={version === 'published'}
          disabled={!published}
          onClick={() => setVersion('published')}
        >
          Опубликованная
        </Button>
      </div>
      <div className="flex gap-2" role="group" aria-label="Язык предпросмотра">
        <Button
          size="sm"
          variant={locale === 'ru' ? 'primary' : 'ghost'}
          aria-pressed={locale === 'ru'}
          onClick={() => setLocale('ru')}
        >
          RU
        </Button>
        <Button
          size="sm"
          variant={locale === 'be' ? 'primary' : 'ghost'}
          aria-pressed={locale === 'be'}
          onClick={() => setLocale('be')}
        >
          BE
        </Button>
      </div>
      <p className="text-xs text-text-muted dark:text-stone-400">
        {version === 'draft'
          ? draftMode === 'saved'
            ? 'Сохранённая рабочая версия на сервере.'
            : 'Включает локальные несохранённые правки.'
          : status === 'Hidden'
            ? 'Сохранённая публичная версия. Сейчас подборка скрыта.'
            : 'Версия, выбранная для показа пользователям.'}{' '}
        Макет мобильной карточки и страницы.
      </p>
      <div className="mx-auto max-w-[360px] space-y-5 rounded-3xl border border-border-light bg-stone-50 p-4 dark:border-border-dark dark:bg-black/15">
        <div className="space-y-2">
          <p className="text-xs text-text-muted dark:text-stone-400">Карточка в каталоге</p>
          <article className="overflow-hidden rounded-xl border border-border-light bg-white dark:border-border-dark dark:bg-surface-dark">
            <EditorialCoverImage
              url={shownCover?.url}
              localUrl={version === 'draft' ? localUrl : undefined}
            />
            <div className="space-y-1 p-3">
              <h3 className="break-words font-display text-lg font-semibold">
                {title || 'Название подборки'}
              </h3>
              <p className="text-sm text-text-muted dark:text-stone-400">
                {items.length} {shopWords[shopPlural.select(items.length)]} · {city}
              </p>
            </div>
          </article>
        </div>
        <div className="space-y-3">
          <p className="text-xs text-text-muted dark:text-stone-400">Страница подборки</p>
          <h3 className="break-words font-display text-xl font-semibold">{title || 'Название подборки'}</h3>
          <p className="text-sm">От CoffeePeek · {city}</p>
          {description && (
            <p className="whitespace-pre-wrap break-words text-sm text-text-muted dark:text-stone-400">{description}</p>
          )}
          <p className="text-sm">Доступно кофеен: {items.length}</p>
          <ol className="space-y-2">
            {items.map((item) => {
              const note = locale === 'be' ? item.noteBe.trim() || item.noteRu : item.noteRu;
              return (
                <li
                  key={item.shopId}
                  className="rounded-lg border border-border-light p-3 dark:border-border-dark"
                >
                  <h4 className="break-words font-medium">{item.name}</h4>
                  {(item.rating != null || item.isOpen != null) && (
                    <p className="text-xs text-text-muted dark:text-stone-400">
                      {item.rating != null
                        ? `★ ${item.rating.toFixed(1)}${item.checkInCount ? ` · ${item.checkInCount} чекинов` : ''}`
                        : ''}
                      {item.isOpen != null
                        ? `${item.rating != null ? ' · ' : ''}${item.isOpen ? 'Открыто' : 'Закрыто'}`
                        : ''}
                    </p>
                  )}
                  <p className="text-xs text-text-muted dark:text-stone-400">
                    {shown.scope === 'Global' ? `${item.cityName || 'Город не указан'} · ` : ''}
                    {item.address}
                  </p>
                  {note && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{note}</p>}
                </li>
              );
            })}
          </ol>
          {!items.length && <p className="text-sm text-text-muted dark:text-stone-400">Пока нет доступных кофеен.</p>}
        </div>
      </div>
    </Card>
  );
}
