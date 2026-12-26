import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { LEGAL } from '../constants/legal';
import canonicalAliases from '../seo/canonicalAliases.json';
import { cityTopics } from '../seo/cityTopics';
import cityCatalog from '../seo/cityCatalog.json';
import shopCatalog from '../seo/shopCatalog.json';
import business from '../content/business.json';

interface PageMetadata {
  description?: string | null;
  canonicalPath?: string;
  search?: string;
  noindex?: boolean;
}

const descriptions: Record<string, string> = {
  '/': 'CoffeePeek — мобильное приложение и гид по кофейням Минска и Беларуси. Карта кофеен, адреса, фотографии, часы работы, впечатления и меню, где оно указано.',
  '/picks': 'Тематические и городские подборки кофеен от редакции CoffeePeek: спешелти, авторские маршруты, уютные места для работы и кофейные открытия.',
  '/search': 'Поиск кофеен и обжарщиков на CoffeePeek: фильтры по городу, волне кофе, способам заваривания, цене и удобствам, адреса и отзывы.',
  '/shops': 'Поиск кофеен и обжарщиков на CoffeePeek: фильтры по городу, волне кофе, способам заваривания, цене и удобствам, адреса и отзывы.',
  '/roasters': 'Обжарщики спешелти кофе на CoffeePeek: кофейни, где варят их зерно, особенности обжарки и контакты.',
  '/map': 'Интерактивная карта кофеен Минска и Беларуси на CoffeePeek: кофейные зоны, волны кофе, адреса, часы работы и отзывы посетителей.',
  '/privacy': 'Политика конфиденциальности сервиса CoffeePeek: какие данные обрабатываются, настройки аналитики и удаление аккаунта.',
  '/terms': 'Условия использования сервиса CoffeePeek: правила платформы, пользовательский контент и контакты.',
  '/download': 'Скачайте мобильное приложение CoffeePeek для iOS и Android: карта кофеен Минска и Беларуси, адреса, часы работы, отзывы и чекины.',
  '/support': 'Помощь с приложением CoffeePeek. Свяжитесь с нами по адресу info@coffeepeek.by.',
};

const BRANDED_TITLE = /(?:[|—]\s*CoffeePeek\s*$|^CoffeePeek\b)/;
const DISCOVERY_FILTER_KEYS = [...shopCatalog.filterKeys, 'lat', 'lon', 'shop'];

export function updatePageMetadata(title: string, pathname: string, { description, canonicalPath, search = '', noindex = false }: PageMetadata = {}): void {
  const trimmedTitle = title.trim();
  const fullTitle = pathname === '/business' ? `CoffeePeek | ${business.title}`
    : trimmedTitle ? (BRANDED_TITLE.test(trimmedTitle) ? trimmedTitle : `CoffeePeek | ${trimmedTitle}`) : 'CoffeePeek';
  const rawPath = canonicalPath ?? pathname;
  const resolvedPath = ((canonicalAliases as Record<string, string>)[rawPath] ?? rawPath).replace(/\/$/, '') || '/';
  const canonical = LEGAL.siteUrl + resolvedPath;
  const catalogPath = pathname.replace(/\/page\/[1-9]\d*$/, '');
  const match = pathname.match(/\/page\/([1-9]\d*)$/);
  const knownPage = !match || Number(match[1]) <= shopCatalog.maxPage;
  const isCatalog = knownPage && (catalogPath === '/shops' || cityTopics.some(topic => topic.path === catalogPath)
    || cityCatalog.some(city => catalogPath === `/cities/${city.slug}`));
  const isDiscoveryListing = isCatalog || ['/picks', '/search', '/roasters', '/map'].includes(pathname);
  const params = new URLSearchParams(search);
  const filteredDiscovery = isDiscoveryListing && DISCOVERY_FILTER_KEYS.some(key => params.has(key));
  const indexablePath = ['/', '/business', '/support', '/privacy', '/terms', '/legal', '/download'].includes(pathname)
    || isDiscoveryListing
    || (/^\/(?:coffee-shops|shops|roasters|picks|users)\/[^/]+$/.test(pathname) && !pathname.endsWith('/new') && !pathname.endsWith('/delete'));
  const excludeFromIndex = noindex || !indexablePath || filteredDiscovery || pathname === '/search';
  const pageDescription = description?.trim()
    || (pathname === '/business' ? business.description : undefined)
    || descriptions[pathname]
    || `${trimmedTitle || 'Кофейни Минска и Беларуси'} на CoffeePeek.`;
  const previous = document.head.querySelector('link[rel="canonical"]')?.getAttribute('href');
  if (excludeFromIndex || previous !== canonical) {
    document.head.querySelectorAll('script[type="application/ld+json"]').forEach(element => element.remove());
  }
  const setTag = (selector: string, tag: 'link' | 'meta', attributes: Record<string, string>) => {
    const [existing, ...duplicates] = document.head.querySelectorAll(selector);
    const element = existing || document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    if (!existing) document.head.append(element);
    duplicates.forEach(duplicate => duplicate.remove());
  };
  setTag('link[rel="canonical"]', 'link', { rel: 'canonical', href: canonical });
  setTag('meta[name="robots"]', 'meta', { name: 'robots', content: `${excludeFromIndex ? 'noindex' : 'index'}, follow` });

  // Preserve rich server-rendered <title> and description tags during initial route-level mount
  // when the canonical URL matches and the page component has not mounted its specific title yet.
  const preserveServerMetadata = !trimmedTitle && !excludeFromIndex && pathname !== '/business' && previous === canonical;
  if (preserveServerMetadata) return;

  document.title = fullTitle;
  for (const [attribute, name, content] of [
    ['name', 'description', pageDescription],
    ['property', 'og:title', fullTitle],
    ['property', 'og:description', pageDescription],
    ['property', 'og:url', canonical],
    ['name', 'twitter:title', fullTitle],
    ['name', 'twitter:description', pageDescription],
  ]) setTag(`meta[${attribute}="${name}"]`, 'meta', { [attribute]: name, content });
}

export function usePageTitle(title: string, { description, canonicalPath, noindex }: PageMetadata = {}): void {
  const { pathname, search } = useLocation();
  useEffect(() => {
    updatePageMetadata(title, pathname, { description, canonicalPath, search, noindex });
  }, [title, pathname, search, description, canonicalPath, noindex]);
}
