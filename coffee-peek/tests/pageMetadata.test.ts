import { updatePageMetadata } from '../src/hooks/usePageTitle';

class HeadElement {
  tag: string;
  private elements: HeadElement[];
  attributes: Record<string, string> = {};
  constructor(tag: string, elements: HeadElement[]) {
    this.tag = tag;
    this.elements = elements;
  }
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  getAttribute(name: string) { return this.attributes[name] ?? null; }
  remove() { this.elements.splice(this.elements.indexOf(this), 1); }
}

let elements: HeadElement[];
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
function matching(selector: string) {
  const [, tag, attribute, value] = /^(\w+)\[([^=]+)="([^"]+)"\]$/.exec(selector)!;
  return elements.filter(element => element.tag === tag && element.getAttribute(attribute) === value);
}
function add(tag: string, attributes: Record<string, string>) {
  const element = new HeadElement(tag, elements);
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
  elements.push(element);
  return element;
}

beforeEach(() => {
  elements = [];
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    title: '', head: { querySelector: (selector: string) => matching(selector)[0], querySelectorAll: matching, append: (element: HeadElement) => elements.push(element) },
    createElement: (tag: string) => new HeadElement(tag, elements),
  } });
});
afterAll(() => {
  if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
  else Reflect.deleteProperty(globalThis, 'document');
});

test.each(['/business', '/privacy', '/terms', '/legal', '/download'])('public information page %s remains indexable with its canonical URL', pathname => {
  updatePageMetadata('CoffeePeek', pathname);
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe(`https://coffeepeek.by${pathname}`);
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

test('home to catalog navigation updates canonical, description and sharing metadata', () => {
  updatePageMetadata('Главная', '/');
  const homeDescription = matching('meta[name="description"]')[0].getAttribute('content');
  add('script', { type: 'application/ld+json' });
  updatePageMetadata('Кофе', '/coffees');
  expect(document.title).toBe('Каталог кофе — CoffeePeek');
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe('https://coffeepeek.by/coffees');
  expect(matching('meta[name="description"]')[0].getAttribute('content')).toContain('Каталог кофе:');
  expect(matching('meta[name="description"]')[0].getAttribute('content')).not.toBe(homeDescription);
  expect(matching('meta[property="og:url"]')[0].getAttribute('content')).toBe('https://coffeepeek.by/coffees');
  expect(matching('meta[name="twitter:title"]')[0].getAttribute('content')).toBe(document.title);
  expect(matching('script[type="application/ld+json"]')).toHaveLength(0);
  updatePageMetadata('Главная', '/');
  expect(matching('meta[name="description"]')[0].getAttribute('content')).toBe(homeDescription);
});

test('catalog pagination keeps its own canonical after JavaScript starts', () => {
  updatePageMetadata('Кофе', '/coffees', { search: '?page=2' });
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe('https://coffeepeek.by/coffees?page=2');
  expect(document.title).toBe('Каталог кофе, страница 2 — CoffeePeek');
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');

  updatePageMetadata('Кофе', '/coffees', { search: '?q=эфиопия' });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  updatePageMetadata('Вход', '/login');
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  updatePageMetadata('Главная', '/');
  expect(matching('meta[name="robots"]')).toHaveLength(1);
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
});

test('entity metadata replaces duplicate server tags and uses the resolved canonical address', () => {
  add('link', { rel: 'canonical', href: 'https://coffeepeek.by/coffees/blend' });
  add('link', { rel: 'canonical', href: 'https://coffeepeek.by/' });
  add('meta', { name: 'description', content: 'Old' });
  add('meta', { name: 'description', content: 'Duplicate' });
  add('script', { type: 'application/ld+json' });
  updatePageMetadata('Blend', '/coffees/old', { canonicalPath: '/coffees/blend', description: 'Шоколад и орехи' });
  expect(matching('link[rel="canonical"]')).toHaveLength(1);
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe('https://coffeepeek.by/coffees/blend');
  expect(matching('meta[name="description"]')).toHaveLength(1);
  expect(matching('meta[property="og:description"]')[0].getAttribute('content')).toBe('Шоколад и орехи');
  expect(matching('script[type="application/ld+json"]')).toHaveLength(1);
});

test.each(['/', '/shops', '/coffee-shops/example'])('an error on public URL %s is not indexable, and recovery restores indexing', pathname => {
  updatePageMetadata('Кофейни', pathname);
  add('script', { type: 'application/ld+json' });
  // Reproduce the ErrorBoundary fallback without changing the public URL.
  updatePageMetadata('Что-то пошло не так', pathname, { noindex: true });
  expect(matching('meta[name="robots"]')).toHaveLength(1);
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  expect(matching('script[type="application/ld+json"]')).toHaveLength(0);
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe(`https://coffeepeek.by${pathname}`);

  updatePageMetadata('Кофейни', pathname);
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
  expect(document.title).not.toContain('Что-то пошло не так');
});

test('an explicit false cannot make private or filtered routes indexable', () => {
  updatePageMetadata('Вход', '/login', { noindex: false });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  updatePageMetadata('Кофейни', '/shops', { noindex: false, search: '?q=кофе' });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
});

test('public check-in stays indexable after JavaScript, while personal and editing routes remain excluded', () => {
  const path = '/check-ins/8125d0ba-d2d1-4b8b-9c7b-19606ed5bfaf';
  updatePageMetadata('Публикация', path, { canonicalPath: path });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('index, follow');
  expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe(`https://coffeepeek.by${path}`);
  for (const privatePath of ['/check-ins', `${path}/edit`, '/check-ins/not-a-public-id']) {
    updatePageMetadata('Чекины', privatePath);
    expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
  }
  updatePageMetadata('Публикация недоступна', path, { noindex: true });
  expect(matching('meta[name="robots"]')[0].getAttribute('content')).toBe('noindex, follow');
});

test('reviewed duplicate uses the same canonical after client navigation as server redirects', () => {
  const aliases = require('../src/seo/canonicalAliases.json') as Record<string, string>;
  for (const [from, to] of Object.entries(aliases)) {
    updatePageMetadata('Кофе', from);
    expect(matching('link[rel="canonical"]')[0].getAttribute('href')).toBe(`https://coffeepeek.by${to}`);
  }
});
