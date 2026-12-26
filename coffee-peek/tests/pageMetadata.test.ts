import { updatePageMetadata } from '../src/hooks/usePageTitle';
import { clearSsrData, consumeSsrAddressData, consumeSsrCheckInData, consumeSsrPageData } from '../src/lib/ssrHydration';

class HeadElement {
  tag: string;
  id = '';
  textContent: string | null = null;
  private elements: HeadElement[];
  attributes: Record<string, string> = {};
  constructor(tag: string, elements: HeadElement[]) {
    this.tag = tag;
    this.elements = elements;
  }
  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
    if (name === 'id') this.id = value;
  }
  getAttribute(name: string) { return this.attributes[name] ?? null; }
  remove() {
    const idx = this.elements.indexOf(this);
    if (idx >= 0) this.elements.splice(idx, 1);
  }
}

let elements: HeadElement[];
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
function matching(selector: string) {
  const [, tag, attribute, value] = /^(\w+)\[([^=]+)="([^"]+)"\]$/.exec(selector)!;
  return elements.filter(element => element.tag === tag && element.getAttribute(attribute) === value);
}
function add(tag: string, attributes: Record<string, string>, textContent?: string) {
  const element = new HeadElement(tag, elements);
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
  if (textContent !== undefined) element.textContent = textContent;
  elements.push(element);
  return element;
}

beforeEach(() => {
  elements = [];
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    title: '',
    getElementById: (id: string) => elements.find(element => element.id === id) ?? null,
    head: { querySelector: (selector: string) => matching(selector)[0], querySelectorAll: matching, append: (element: HeadElement) => elements.push(element) },
    createElement: (tag: string) => new HeadElement(tag, elements),
  } });
});
afterAll(() => {
  if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
  else Reflect.deleteProperty(globalThis, 'document');
});

test.each(['/', '/picks', '/shops', '/shops/page/2', '/cities/minsk', '/cities/minsk/specialty/page/2', '/cities/minsk/metro/nemiga', '/cities/grodno/pet-friendly', '/roasters', '/map', '/business', '/support', '/privacy', '/terms', '/legal', '/download'])('public page %s remains indexable with its canonical URL', pathname => {
  updatePageMetadata('CoffeePeek', pathname);
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe(pathname === '/' ? 'https://coffeepeek.by/' : `https://coffeepeek.by${pathname}`);
});

test('filtered discovery routes become noindex, follow with clean canonical URL', () => {
  updatePageMetadata('Поиск кофеен', '/search');
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');

  updatePageMetadata('Поиск кофеен', '/search', { search: '?q=v60&city=minsk' });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe('https://coffeepeek.by/search');

  updatePageMetadata('Подборки', '/picks', { search: '?city=minsk' });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe('https://coffeepeek.by/picks');

  updatePageMetadata('Карта кофеен', '/map', { search: '?lat=53.9&lon=27.56' });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe('https://coffeepeek.by/map');
});

test('editorial pick detail and roaster detail routes remain indexable', () => {
  updatePageMetadata('Мова і кава — подборка кофеен | CoffeePeek', '/picks/coffeepeek-ee90e594', { canonicalPath: '/picks/coffeepeek-ee90e594' });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe('https://coffeepeek.by/picks/coffeepeek-ee90e594');

  updatePageMetadata('Roast — обжарщик кофе | CoffeePeek', '/roasters/roast', { canonicalPath: '/roasters/roast' });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe('https://coffeepeek.by/roasters/roast');
});

test('business metadata remains specific and indexable during route-level and page-level effects', () => {
  for (const title of ['', 'Для бизнеса — управление страницей']) {
    updatePageMetadata(title, '/business', { search: '?utm_source=test' });
    expect(document.title).toBe('CoffeePeek | Для бизнеса — управление страницей');
    expect(matching('meta[name="description"]')[0].getAttribute('content')).toContain('Управляйте страницей своей кофейни или обжарщика');
    expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
    expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe('https://coffeepeek.by/business');
  }
});

test('route-level empty title mount preserves server-rendered shop title, description, and JSON-LD until page title mounts', () => {
  document.title = '1801 кофе — Минск, пр. Независимости 95 — меню и цены, часы работы, отзывы | CoffeePeek';
  add('link', { rel: 'canonical', href: 'https://coffeepeek.by/coffee-shops/1801' });
  add('meta', { name: 'description', content: 'Спешелти кофейня в центре Минска.' });
  add('script', { type: 'application/ld+json' }, '{"@type":"CafeOrCoffeeShop"}');

  updatePageMetadata('', '/coffee-shops/1801');
  expect(document.title).toBe('1801 кофе — Минск, пр. Независимости 95 — меню и цены, часы работы, отзывы | CoffeePeek');
  expect(matching('meta[name="description"]')[0].getAttribute('content')).toBe('Спешелти кофейня в центре Минска.');
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
  expect(matching('script[type="application/ld+json"]')).toHaveLength(1);
});

test('branded titles with "| CoffeePeek" or "CoffeePeek —" are not double-prefixed', () => {
  updatePageMetadata('1801 кофе — Минск — меню, отзывы | CoffeePeek', '/coffee-shops/1801');
  expect(document.title).toBe('1801 кофе — Минск — меню, отзывы | CoffeePeek');
  updatePageMetadata('CoffeePeek — кофейни Минска и Беларуси', '/');
  expect(document.title).toBe('CoffeePeek — кофейни Минска и Беларуси');
});

test('home to retired or private route navigation strips previous JSON-LD and marks retired routes noindex', () => {
  updatePageMetadata('Главная', '/');
  const homeDescription = matching('meta[name="description"]')[0].getAttribute('content');
  add('script', { type: 'application/ld+json' });

  for (const retired of ['/coffees', '/coffees/bean', '/cities/unknown', '/cities/minsk/metro/unknown', '/cities/brest/breakfast', '/shops/page/501', '/collections/123', '/login', '/profile/delete']) {
    updatePageMetadata('Раздел', retired);
    expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  }
  expect(matching('script[type="application/ld+json"]')).toHaveLength(0);

  updatePageMetadata('Главная', '/');
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
  expect(matching('meta[name="description"]')[0].getAttribute('content')).toBe(homeDescription);
});

test('entity metadata replaces duplicate server tags and uses the resolved canonical address', () => {
  add('link', { rel: 'canonical', href: 'https://coffeepeek.by/coffee-shops/1801' });
  add('link', { rel: 'canonical', href: 'https://coffeepeek.by/' });
  add('meta', { name: 'description', content: 'Old' });
  add('meta', { name: 'description', content: 'Duplicate' });
  add('script', { type: 'application/ld+json' });
  updatePageMetadata('1801 кофе — Минск — меню, отзывы | CoffeePeek', '/shops/1801', { canonicalPath: '/coffee-shops/1801', description: 'Спешелти кофе и фильтр' });
  expect(matching('link[rel="canonical"]')).toHaveLength(1);
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe('https://coffeepeek.by/coffee-shops/1801');
  expect(matching('meta[name="description"]')).toHaveLength(1);
  expect(matching('meta[property="og:description"]')[0].getAttribute('content')).toBe('Спешелти кофе и фильтр');
  expect(matching('script[type="application/ld+json"]')).toHaveLength(1);
});

test.each(['/', '/coffee-shops/example', '/picks/one', '/roasters/roast', '/users/maria'])('an error on public URL %s is not indexable, and recovery restores indexing', pathname => {
  updatePageMetadata('Кофейни', pathname);
  add('script', { type: 'application/ld+json' });
  updatePageMetadata('Что-то пошло не так', pathname, { noindex: true });
  expect(matching('meta[name="robots"]')).toHaveLength(1);
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  expect(matching('script[type="application/ld+json"]')).toHaveLength(0);
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe(`https://coffeepeek.by${pathname}`);

  updatePageMetadata('Кофейни', pathname);
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
  expect(document.title).not.toContain('Что-то пошло не так');
});

test('shareable check-in links keep canonical and follow links while remaining excluded from search indexing', () => {
  const path = '/check-ins/8125d0ba-d2d1-4b8b-9c7b-19606ed5bfaf';
  updatePageMetadata('Публикация', path, { canonicalPath: path, noindex: true });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe(`https://coffeepeek.by${path}`);
  updatePageMetadata('Публикация', path, { canonicalPath: path, noindex: false });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
});

test('reviewed duplicate uses the same canonical after client navigation as server redirects', () => {
  const aliases = require('../src/seo/canonicalAliases.json') as Record<string, string>;
  for (const [from, to] of Object.entries(aliases)) {
    updatePageMetadata('Кофе', from);
    expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe(`https://coffeepeek.by${to}`);
  }
});

test('SSR hydration consumes matching shop, roaster, check-in, and page payloads until the first page is committed', () => {
  const address = { slug: '1801', canonicalPath: '/coffee-shops/1801', revision: 1, isAlias: false };
  add('script', { id: 'coffeepeek-ssr-data', type: 'application/json' }, JSON.stringify({
    kind: 'shops', segment: '1801', address, data: { name: '1801 кофе' },
  }));
  expect(consumeSsrAddressData('shops', 'other')).toBeUndefined();
  expect(consumeSsrAddressData('shops', '1801')).toEqual({ address, data: { name: '1801 кофе' } });
  expect(consumeSsrAddressData('shops', '1801')).toBeDefined();
  clearSsrData();
  expect(consumeSsrAddressData('shops', '1801')).toBeUndefined();

  const roasterAddr = { slug: 'roast', canonicalPath: '/roasters/roast', revision: 1, isAlias: false };
  add('script', { id: 'coffeepeek-ssr-data', type: 'application/json' }, JSON.stringify({
    kind: 'roasters', segment: 'roast', address: roasterAddr, data: { name: 'Roast' },
  }));
  expect(consumeSsrAddressData('roasters', 'roast')).toEqual({ address: roasterAddr, data: { name: 'Roast' } });
  clearSsrData();

  add('script', { id: 'coffeepeek-ssr-data', type: 'application/json' }, JSON.stringify({
    kind: 'pick', key: 'mova', data: { slug: 'mova', title: 'Мова і кава', items: [] },
  }));
  expect(consumeSsrPageData('pick', 'other')).toBeUndefined();
  expect(consumeSsrPageData('pick', 'mova')).toMatchObject({ slug: 'mova', title: 'Мова і кава' });
  clearSsrData();
  expect(consumeSsrPageData('pick', 'mova')).toBeUndefined();

  add('script', { id: 'coffeepeek-ssr-data', type: 'application/json' }, JSON.stringify({
    kind: 'check-in', id: 'post-1', data: { id: 'post-1', visibility: 'Public', moderationState: 'Approved' },
  }));
  expect(consumeSsrCheckInData('post-1')).toMatchObject({ id: 'post-1', visibility: 'Public' });
  clearSsrData();
  expect(consumeSsrCheckInData('post-1')).toBeUndefined();
});
