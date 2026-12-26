import {
  editorialDraftFromForm,
  editorialFormFromRevision,
  editorialFormSchema,
  editorialOperationId,
  editorialPublishErrors,
  editorialPublishTarget,
  emptyEditorialForm,
  reorderEditorialItems,
} from '../src/utils/editorialCollections';
import { calculateEditorialCrop, fitEditorialSource } from '../src/utils/editorialCover';
import type { EditorialEditor, EditorialRevision } from '../src/api/editorialCollections';

const item = {
  shopId: 'shop-1',
  name: 'Фильтр',
  cityId: 'minsk',
  cityName: 'Минск',
  available: true,
  noteRu: '',
  noteBe: '',
};
const form = () => ({ ...emptyEditorialForm(), titleRu: ' За фильтром ', items: [item] });

test('a named draft can be saved before its cover and composition are ready', () => {
  expect(editorialFormSchema.safeParse({ ...emptyEditorialForm(), titleRu: 'Утро' }).success).toBe(true);
  expect(editorialPublishErrors({ ...emptyEditorialForm(), titleRu: 'Утро' }, false)).toEqual([
    'Добавьте и сохраните обложку.',
    'Добавьте хотя бы одну доступную кофейню.',
  ]);
});

test.each([
  [1280, 720, 880, 400],
  [720, 1280, 280, 300],
  [1000, 1000, 800, 400],
  [100, 80, 900, 600],
  [1280, 100, 260, 200],
])('the complete %s×%s source fits a %s×%s workspace without distortion or upscaling', (width, height, availableWidth, availableHeight) => {
  const fitted = fitEditorialSource(width, height, availableWidth, availableHeight);
  expect(fitted.width).toBeLessThanOrEqual(availableWidth);
  expect(fitted.height).toBeLessThanOrEqual(availableHeight);
  expect(fitted.width).toBeLessThanOrEqual(width);
  expect(fitted.height).toBeLessThanOrEqual(height);
  expect(fitted.width / fitted.height).toBeCloseTo(width / height);
});

test('a not-yet-measured crop workspace has no image instead of overflowing the dialog', () => {
  expect(fitEditorialSource(1280, 720, 0, 0)).toEqual({ width: 0, height: 0 });
});
test('city, text, count and duplicate rules follow backend limits', () => {
  expect(editorialFormSchema.safeParse({ ...form(), scope: 'City', cityId: '' }).success).toBe(false);
  expect(editorialFormSchema.safeParse({ ...form(), scope: 'City', cityId: 'minsk' }).success).toBe(true);
  expect(editorialFormSchema.safeParse({ ...form(), titleRu: 'x'.repeat(101) }).success).toBe(false);
  expect(editorialFormSchema.safeParse({ ...form(), titleBe: 'a\nb' }).success).toBe(false);
  expect(editorialFormSchema.safeParse({ ...form(), descriptionRu: 'x'.repeat(1001) }).success).toBe(false);
  expect(editorialFormSchema.safeParse({ ...form(), items: [item, item] }).success).toBe(false);
  expect(
    editorialFormSchema.safeParse({ ...form(), items: [{ ...item, noteBe: 'x'.repeat(301) }] }).success,
  ).toBe(false);
  expect(editorialFormSchema.safeParse({ ...form(), sortOrder: 0.1 }).success).toBe(false);
  expect(editorialFormSchema.safeParse({ ...form(), sortOrder: 100001 }).success).toBe(false);
  expect(
    editorialFormSchema.safeParse({
      ...form(),
      items: Array.from({ length: 51 }, (_, index) => ({ ...item, shopId: String(index) })),
    }).success,
  ).toBe(false);
});
test('global composition preserves manual order across cities without sending view metadata', () => {
  const draft = editorialDraftFromForm({
    ...form(),
    cityId: 'old-city',
    descriptionBe: '  ',
    items: [{ ...item, shopId: 'b', cityId: 'brest', noteRu: ' Завтраки ' }, item],
  });
  expect(draft).toEqual({
    titleRu: 'За фильтром',
    titleBe: null,
    descriptionRu: null,
    descriptionBe: null,
    scope: 'Global',
    cityId: null,
    sortOrder: 0,
    items: [
      { shopId: 'b', noteRu: 'Завтраки', noteBe: null },
      { shopId: 'shop-1', noteRu: null, noteBe: null },
    ],
    removeCover: false,
  });
});
test('saved unavailable references survive editor round-trip and do not block publishing a valid city collection', () => {
  const revision = {
    ...form(),
    id: 'revision',
    number: 2,
    items: [
      item,
      {
        ...item,
        shopId: 'deleted',
        available: false,
        cityId: null,
        unavailableReason: 'Deleted',
        noteRu: null,
        noteBe: null,
      },
    ],
    visibleShopCount: 1,
    totalShopCount: 2,
    createdAtUtc: '',
  } as EditorialRevision;
  const restored = editorialFormFromRevision(revision);
  expect(restored.items[1].noteRu).toBe('');
  expect(editorialDraftFromForm(restored).items[1].shopId).toBe('deleted');
  expect(editorialPublishErrors({ ...restored, scope: 'City', cityId: 'minsk' }, true)).toEqual([]);
});
test('public places from the wrong city and moved places block publication', () => {
  expect(editorialPublishErrors({ ...form(), scope: 'City', cityId: 'brest' }, true)).toContain(
    'Все кофейни городской подборки должны находиться в выбранном городе.',
  );
  expect(
    editorialPublishErrors(
      {
        ...form(),
        scope: 'City',
        cityId: 'minsk',
        items: [item, { ...item, shopId: 'moved', available: false, unavailableReason: 'CityChanged' }],
      },
      true,
    ),
  ).toContain('Все кофейни городской подборки должны находиться в выбранном городе.');
});
test('reordering is immutable, bounded and consistent for keyboard and drag', () => {
  const original = ['a', 'b', 'c'];
  expect(reorderEditorialItems(original, 0, 2)).toEqual(['b', 'c', 'a']);
  expect(original).toEqual(['a', 'b', 'c']);
  expect(reorderEditorialItems(original, 0, -1)).toBe(original);
});
test('one operation ID is retained across retries but changes with payload or base revision', () => {
  const original = editorialOperationId(undefined, 'draft:1');
  expect(editorialOperationId(original, 'draft:1')).toBe(original);
  expect(editorialOperationId(original, 'draft:2').id).not.toBe(original.id);
});
test.each([
  [1280, 720],
  [720, 1280],
  [1000, 1000],
])('crop stays 3:2 and in bounds on %s×%s originals', (width, height) => {
  for (const zoom of [1, 2.5])
    for (const x of [0, 0.5, 1])
      for (const y of [0, 0.5, 1]) {
        const crop = calculateEditorialCrop(width, height, zoom, x, y);
        expect((crop.width * width) / (crop.height * height)).toBeCloseTo(1.5);
        expect(crop.x).toBeGreaterThanOrEqual(0);
        expect(crop.y).toBeGreaterThanOrEqual(0);
        expect(crop.x + crop.width).toBeLessThanOrEqual(1.000001);
        expect(crop.y + crop.height).toBeLessThanOrEqual(1.000001);
      }
});

test('publish confirmation keeps its explicitly selected saved revision when a fresh editor arrives', () => {
  const editor = {
    id: 'collection',
    revision: 3,
    draftRevisionId: 'draft-A',
    draft: { number: 2 },
  } as EditorialEditor;
  const selected = editorialPublishTarget(editor);
  editor.revision = 4;
  editor.draftRevisionId = 'draft-B';
  editor.draft.number = 3;
  expect(selected).toEqual({
    collectionId: 'collection',
    expectedRevision: 3,
    revisionId: 'draft-A',
    number: 2,
  });
  expect(editorialPublishTarget(editor)).toEqual({
    collectionId: 'collection',
    expectedRevision: 4,
    revisionId: 'draft-B',
    number: 3,
  });
});
