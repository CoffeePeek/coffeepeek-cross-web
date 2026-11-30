import { z } from 'zod';
import type {
  EditorialCoverUpload,
  EditorialDraftInput,
  EditorialEditor,
  EditorialRevision,
  EditorialShop,
  EditorialStatus,
} from '../api/editorialCollections';

const optionalText = (max: number) => z.string().max(max, `Не больше ${max} символов`);
export const editorialFormSchema = z
  .object({
    titleRu: z
      .string()
      .trim()
      .min(1, 'Введите название на русском')
      .max(100, 'Не больше 100 символов')
      .regex(/^[^\x00-\x1f\x7f]*$/, 'Название не должно содержать переносы строк'),
    titleBe: optionalText(100).regex(/^[^\x00-\x1f\x7f]*$/, 'Название не должно содержать переносы строк'),
    descriptionRu: optionalText(1000),
    descriptionBe: optionalText(1000),
    scope: z.enum(['City', 'Global']),
    cityId: z.string(),
    sortOrder: z.number().int('Введите целое число').min(0).max(100000),
    items: z
      .array(
        z.object({
          shopId: z.string().min(1),
          slug: z.string().nullable().optional(),
          name: z.string(),
          address: z.string().nullable().optional(),
          cityId: z.string().nullable().optional(),
          cityName: z.string().nullable().optional(),
          available: z.boolean(),
          unavailableReason: z.string().nullable().optional(),
          coverUrl: z.string().nullable().optional(),
          rating: z.number().nullable().optional(),
          checkInCount: z.number().optional(),
          isOpen: z.boolean().nullable().optional(),
          noteRu: optionalText(300),
          noteBe: optionalText(300),
        }),
      )
      .max(50, 'В подборке может быть не больше 50 кофеен'),
  })
  .superRefine((value, context) => {
    if (value.scope === 'City' && !value.cityId)
      context.addIssue({ code: 'custom', path: ['cityId'], message: 'Выберите город' });
    if (new Set(value.items.map((item) => item.shopId)).size !== value.items.length) {
      context.addIssue({ code: 'custom', path: ['items'], message: 'Кофейни не должны повторяться' });
    }
  });
export type EditorialFormValues = z.infer<typeof editorialFormSchema>;
export const emptyEditorialForm = (): EditorialFormValues => ({
  titleRu: '',
  titleBe: '',
  descriptionRu: '',
  descriptionBe: '',
  scope: 'Global',
  cityId: '',
  sortOrder: 0,
  items: [],
});
export function editorialFormFromRevision(revision: EditorialRevision): EditorialFormValues {
  return {
    titleRu: revision.titleRu,
    titleBe: revision.titleBe ?? '',
    descriptionRu: revision.descriptionRu ?? '',
    descriptionBe: revision.descriptionBe ?? '',
    scope: revision.scope,
    cityId: revision.cityId ?? '',
    sortOrder: revision.sortOrder,
    items: revision.items.map((item) => ({ ...item, noteRu: item.noteRu ?? '', noteBe: item.noteBe ?? '' })),
  };
}
const clean = (value: string) => value.trim() || null;
export function editorialDraftFromForm(
  form: EditorialFormValues,
  coverUpload?: EditorialCoverUpload,
  removeCover = false,
): EditorialDraftInput {
  return {
    titleRu: form.titleRu.trim(),
    titleBe: clean(form.titleBe),
    descriptionRu: clean(form.descriptionRu),
    descriptionBe: clean(form.descriptionBe),
    scope: form.scope,
    cityId: form.scope === 'City' ? form.cityId : null,
    sortOrder: form.sortOrder,
    items: form.items.map((item) => ({
      shopId: item.shopId,
      noteRu: clean(item.noteRu),
      noteBe: clean(item.noteBe),
    })),
    ...(coverUpload ? { coverUpload } : {}),
    removeCover,
  };
}
export function editorialPublishErrors(form: EditorialFormValues, hasCover: boolean): string[] {
  const errors: string[] = [];
  if (!form.titleRu.trim()) errors.push('Укажите название на русском.');
  if (!hasCover) errors.push('Добавьте и сохраните обложку.');
  if (!form.items.some((item) => item.available && (form.scope === 'Global' || item.cityId === form.cityId)))
    errors.push('Добавьте хотя бы одну доступную кофейню.');
  if (form.scope === 'City' && !form.cityId) errors.push('Выберите город.');
  if (
    form.scope === 'City' &&
    form.items.some(
      (item) => item.unavailableReason === 'CityChanged' || (item.available && item.cityId !== form.cityId),
    )
  )
    errors.push('Все кофейни городской подборки должны находиться в выбранном городе.');
  return errors;
}
export const editorialStatusLabels: Record<EditorialStatus, string> = {
  Draft: 'Черновик',
  Published: 'Опубликована',
  Hidden: 'Скрыта',
};
export function editorialShopAvailable(
  item: EditorialShop,
  form: Pick<EditorialFormValues, 'scope' | 'cityId'>,
) {
  return item.available && (form.scope === 'Global' || item.cityId === form.cityId);
}
export function reorderEditorialItems<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return items;
  const next = [...items];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}
/** Retain the same operation ID when retrying an unchanged command after a lost response. */
export function editorialOperationId(
  previous: { signature: string; id: string } | undefined,
  signature: string,
) {
  return previous?.signature === signature ? previous : { signature, id: crypto.randomUUID() };
}

export const editorialUnavailableLabels: Record<string, string> = {
  Deleted: 'кофейня удалена',
  Hidden: 'кофейня скрыта',
  NotPublic: 'кофейня не опубликована',
  PermanentlyClosed: 'кофейня закрыта навсегда',
  TemporarilyClosed: 'кофейня временно закрыта',
  CityChanged: 'изменился город кофейни',
};

/** Capture at the publish click, before a confirmation or a background refetch can replace the editor. */
export function editorialPublishTarget(editor: EditorialEditor) {
  return {
    collectionId: editor.id,
    expectedRevision: editor.revision,
    revisionId: editor.draftRevisionId,
    number: editor.draft.number,
  };
}
export type EditorialPublishTarget = ReturnType<typeof editorialPublishTarget>;
