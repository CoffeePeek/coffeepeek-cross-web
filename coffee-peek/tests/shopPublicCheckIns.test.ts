import { Children, createElement, isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CheckInDto } from '../src/api/coffeeshop';

jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('../src/hooks/queries/useCheckIns', () => ({ usePublicCheckIns: jest.fn() }));
jest.mock('../src/hooks/useLoadMoreOnScroll', () => ({ useLoadMoreOnScroll: jest.fn(() => undefined) }));
jest.mock('../src/components/CheckInCard', () => ({ __esModule: true, default: ({ item }: { item: CheckInDto }) => createElement('article', {}, item.text) }));
jest.mock('../src/components/mobile-app/AppInstallButton', () => ({ __esModule: true, default: ({ placement }: { placement: string }) => createElement('button', { 'data-placement': placement }) }));
jest.mock('../src/components/skeletons', () => ({ CheckInCardSkeleton: () => createElement('p', {}, 'Загрузка первой страницы') }));
import { usePublicCheckIns } from '../src/hooks/queries/useCheckIns';
import { useLoadMoreOnScroll } from '../src/hooks/useLoadMoreOnScroll';
import { ShopPublicCheckIns } from '../src/components/coffeeshop/ShopPublicCheckIns';

const checkIn = (id: string, text = id, changes = {}): CheckInDto => ({
  id, text, author: { slug: id }, rating: { coffee: 5, service: 4, place: 3 },
  createdAtUtc: '2026-12-01T10:00:00Z', photos: [], visibility: 'Public', moderationState: 'Approved',
  ...changes,
} as unknown as CheckInDto);
const props = { shopSlug: 'coffee', coffeeShopName: 'Кофейня', averageRating: 4.3, totalCount: 21 };
const result = (changes = {}) => ({
  data: { pages: [{ items: [checkIn('one', 'Первый чекин'), checkIn('two', 'Второй чекин')] }] },
  isPending: false, isSuccess: true, isFetching: false, isFetchingNextPage: false,
  isError: false, isFetchNextPageError: false, hasNextPage: true,
  fetchNextPage: jest.fn(), refetch: jest.fn(), ...changes,
});
let query: ReturnType<typeof result>;
const render = (overrides = {}) => renderToStaticMarkup(createElement(ShopPublicCheckIns, { ...props, ...overrides }));

function findButton(node: ReactNode, label: string): { onClick: () => void } | undefined {
  let found: { onClick: () => void } | undefined;
  Children.forEach(node, child => {
    if (!isValidElement<{ children?: ReactNode; onClick: () => void }>(child)) return;
    if (child.type === 'button' && child.props.children === label) found = child.props;
    else found ??= findButton(child.props.children, label);
  });
  return found;
}

beforeEach(() => {
  jest.clearAllMocks();
  query = result();
  jest.mocked(usePublicCheckIns).mockImplementation(() => query as never);
});

test('loads the guest cursor feed for this shop and deduplicates overlapping pages', () => {
  query.data.pages.push({ items: [checkIn('two', 'Второй чекин'), checkIn('three', 'Третий чекин'),
    checkIn('private', 'Скрытый текст', { visibility: 'Private' }),
    checkIn('pending', 'Текст на модерации', { moderationState: 'Pending' })] });
  const html = render();
  expect(usePublicCheckIns).toHaveBeenCalledWith({ coffeeShopSlug: 'coffee', pageSize: 10 }, true);
  expect(html).toContain('Первый чекин');
  expect(html).toContain('Третий чекин');
  expect(html.match(/Второй чекин/g)).toHaveLength(1);
  expect(html).not.toContain('Скрытый текст');
  expect(html).not.toContain('Текст на модерации');
  expect(html).not.toContain('Войти');
  expect(html).not.toContain('Зарегистрироваться');
  const [enabled, load] = jest.mocked(useLoadMoreOnScroll).mock.calls.at(-1)!;
  expect(enabled).toBe(true);
  load();
  expect(query.fetchNextPage).toHaveBeenCalledWith({ cancelRefetch: false });
});

test.each([{ isFetching: true }, { isError: true }, { hasNextPage: false }])('automatic loading pauses for %j', state => {
  Object.assign(query, state);
  render();
  expect(jest.mocked(useLoadMoreOnScroll).mock.calls.at(-1)?.[0]).toBe(false);
});

test('next-page progress keeps the previous cards visible', () => {
  Object.assign(query, { isFetching: true, isFetchingNextPage: true });
  const html = render();
  expect(html).toContain('Первый чекин');
  expect(html).toContain('role="status"');
  expect(html).toContain('Загрузка чекинов…');
  expect(html).not.toContain('Все публичные чекины загружены');
});

test.each([true, false])('failed page preserves cards and retries the failed request (next: %s)', next => {
  Object.assign(query, { isError: true, isSuccess: false, isFetchNextPageError: next });
  const html = render();
  expect(html).toContain('Первый чекин');
  expect(html).toContain('role="alert"');
  findButton(ShopPublicCheckIns(props), 'Повторить загрузку')!.onClick();
  expect(next ? query.fetchNextPage : query.refetch).toHaveBeenCalledTimes(1);
  expect(next ? query.refetch : query.fetchNextPage).not.toHaveBeenCalled();
});

test('embedded preview remains visible during the first request but is replaced by the feed', () => {
  const preview = [checkIn('preview', 'Превью из кофейни')];
  Object.assign(query, { data: undefined, isPending: true, isSuccess: false, hasNextPage: false });
  expect(render({ initialCheckIns: preview })).toContain('Превью из кофейни');
  expect(render({ initialCheckIns: preview })).not.toContain('Загрузка первой страницы');
  query = result();
  expect(render({ initialCheckIns: preview })).not.toContain('Превью из кофейни');
  expect(render({ initialCheckIns: preview })).toContain('Первый чекин');
});

test('failed first request never claims the shop has no check-ins', () => {
  Object.assign(query, { data: undefined, isPending: false, isError: true, isSuccess: false });
  const html = render();
  expect(html).toContain('Не удалось загрузить публичные чекины');
  expect(html).not.toContain('пока нет');
  expect(html).not.toContain('первый чекин');
});

test('empty and completed feeds show their own state without a load-more action', () => {
  query.hasNextPage = false;
  expect(render()).toContain('Все публичные чекины загружены');
  expect(render()).not.toContain('Загрузить ещё');
  query.data.pages = [{ items: [] }];
  const html = render({ totalCount: 0 });
  expect(html).toContain('Оставьте здесь первый чекин');
  expect(html).toContain('data-placement="shop_check_ins"');
  expect(html).not.toContain('Все публичные чекины загружены');
});

test('changing the shop uses a different feed and does not carry previous cards', () => {
  expect(render()).toContain('Первый чекин');
  query = result({ data: { pages: [{ items: [checkIn('other', 'Чекин другой кофейни')] }] } });
  const html = render({ shopSlug: 'other-shop' });
  expect(usePublicCheckIns).toHaveBeenLastCalledWith({ coffeeShopSlug: 'other-shop', pageSize: 10 }, true);
  expect(html).toContain('Чекин другой кофейни');
  expect(html).not.toContain('Первый чекин');
});
