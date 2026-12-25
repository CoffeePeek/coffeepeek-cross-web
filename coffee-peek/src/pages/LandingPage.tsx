import cityCatalog from '../seo/cityCatalog.json';
import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getEditorialCollections } from '../api/editorialCollections';
import { useAttributionReady } from '../hooks/useAttributionReady';
import { useTheme } from '../contexts/ThemeContext';
import { brand, card, dark, getThemeColors, shadow } from '../design-system';
import { usePageTitle } from '../hooks/usePageTitle';
import { AppIcon } from '../components/icons';
import { ArrowRight, Compass, MagnifyingGlass, MapTrifold, Sparkle } from '../components/Icon';
import { CityLandmarkIcon } from '../components/discovery/CityLandmarkIcon';
import { EditorialCollectionCard } from '../components/discovery/EditorialCollectionCard';
import '../components/discovery/Discovery.css';
import { MobileAppDownload } from '../components/mobile-app';
import AppDownloadOptions from '../components/mobile-app/AppDownloadOptions';
import Header from '../components/Header';
import Mascot from '../components/Mascot';
import './LandingPage.css';

const appScreenshots = ['shops', 'map', 'feed'] as const;
const questions = [
  { title: 'Что такое CoffeePeek?', answer: 'CoffeePeek — приложение для тех, кто любит кофе. Находи кофейни на карте, сохраняй любимые места и делись впечатлениями от каждой чашки.' },
  { title: 'Где искать кофейни и оставлять чекины?', answer: 'На сайте открыты поиск кофеен, обжарщиков, подборки и карта. Чтобы оставлять чекины, сохранять любимые места и вести кофейную полку, установи приложение CoffeePeek.' },
  { title: 'Можно открыть ссылку без приложения?', answer: 'Да. Ссылки на кофейни, подборки, обжарщиков, чекины и публичные профили открываются в браузере без аккаунта.' },
  { title: 'Нужна ли регистрация?', answer: 'Открытые страницы и каталоги по ссылке можно смотреть без аккаунта. Чтобы сохранять любимые места и делиться своими впечатлениями, войди в аккаунт в приложении.' },
];

const quickExplore = [
  {
    to: '/shops',
    title: 'Поиск кофеен и обжарщиков',
    description: 'Фильтры по городу, волне кофе, цене, способам заваривания и времени работы.',
    icon: MagnifyingGlass,
  },
  {
    to: '/picks',
    title: 'Подборки CoffeePeek',
    description: 'Тематические маршруты и проверенные заведения от редакции.',
    icon: Compass,
  },
  {
    to: '/map',
    title: 'Карта кофеен',
    description: 'Кофейные зоны, ближайшие точки и мгновенный переход к меню и отзывам.',
    icon: MapTrifold,
  },
] as const;

const LandingPage: React.FC = () => {
  useAttributionReady();
  usePageTitle('CoffeePeek — кофейни Минска и Беларуси: карта, меню и отзывы', {
    description: 'CoffeePeek — мобильное приложение и гид по кофейням Минска и Беларуси. Карта кофеен, адреса, фотографии, часы работы, впечатления и меню, где оно указано.',
  });
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const picksPreview = useQuery({
    queryKey: ['landing', 'editorial-picks', 'minsk'],
    queryFn: ({ signal }) => getEditorialCollections({ citySlug: 'minsk' }, signal),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const previewItems = picksPreview.data?.items.slice(0, 6) ?? [];

  return (
    <div className="landing-page min-h-screen" style={{
      background: c.background, color: c.textPrimary,
      '--landing-border': c.border, '--landing-muted': c.textSecondary,
      '--landing-accent': brand.primary, '--landing-radius': `${card.borderRadius}px`,
      '--landing-shadow': shadow.card, '--landing-device': dark.background,
      '--disc-surface': c.surface, '--disc-border': c.border, '--disc-text': c.textPrimary,
      '--disc-muted': c.textSecondary, '--disc-accent': brand.primary,
      '--disc-inset': theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(28,25,23,0.04)',
      '--disc-shadow': shadow.card, '--disc-shadow-hover': shadow.cardHover,
    } as React.CSSProperties}>
      <Header />
      <main id="main-content">
        <section className="landing-container landing-hero" aria-labelledby="landing-title">
          <div className="min-w-0">
            <p className="landing-eyebrow">Твой кофейный гид</p>
            <h1 id="landing-title" className="landing-title mt-6 font-extended font-black">
              Хороший кофе.<br /><span className="landing-accent">В твоём городе.</span>
            </h1>
            <p className="landing-description mt-6 max-w-[520px]">
              Находи новые кофейни, запоминай любимые чашки и делись маленькими открытиями. CoffeePeek собирает твою кофейную жизнь в одном приложении.
            </p>
            <div className="mt-8"><AppDownloadOptions layout="inline" /></div>
            <p className="mt-5 text-sm leading-relaxed" style={{ color: c.textSecondary }}>Карта кофеен, чекины и любимые места — всегда под рукой.</p>
          </div>
          <div className="landing-preview" aria-hidden="true" inert>
            {appScreenshots.map(screen => <div key={screen} className={`landing-preview-screen landing-preview-${screen}`}>
              <img src={`/images/app-screenshots/${screen}-${theme}.webp`} alt="" width={480} height={1041}
                loading={screen === 'map' ? undefined : 'lazy'} fetchPriority={screen === 'map' ? undefined : 'low'}
                decoding="async" className="landing-app-screenshot" />
            </div>)}
          </div>
        </section>

        <section id="explore" className="landing-section-border" style={{ borderColor: c.border }} aria-labelledby="explore-title">
          <div className="landing-container py-12 lg:py-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="landing-eyebrow">Открывай на сайте</p>
                <h2 id="explore-title" className="landing-heading mt-4 font-extended font-bold">
                  Выбирай место <span className="landing-accent">прямо сейчас.</span>
                </h2>
              </div>
              <Link to="/roasters" className="landing-link text-sm">
                Все обжарщики <ArrowRight size={17} aria-hidden />
              </Link>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {quickExplore.map(({ to, title, description, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  className="discovery-card group flex-col justify-between p-5 sm:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border"
                      style={{ borderColor: `${brand.primary}40`, background: `${brand.primary}18`, color: brand.primary }}
                    >
                      <Icon size={22} weight="fill" aria-hidden />
                    </span>
                    <ArrowRight size={20} color={brand.primary} className="mt-1 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </div>
                  <div className="mt-5">
                    <h3 className="text-lg font-extrabold tracking-tight group-hover:underline">{title}</h3>
                    <p className="mt-2 text-sm leading-relaxed" style={{ color: c.textSecondary }}>{description}</p>
                  </div>
                </Link>
              ))}
            </div>

            <nav aria-labelledby="landing-cities-title" className="mt-8 sm:mt-12">
              <h3 id="landing-cities-title" className="text-xl font-extrabold tracking-tight sm:text-2xl">Кофейни по городам</h3>
              <div className="landing-cities mt-3 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4 xl:grid-cols-8">
                {cityCatalog.map(city => (
                  <Link className="landing-city" key={city.slug} to={`/cities/${city.slug}`} title={`Кофейни ${city.genitive}`}>
                    <span className="landing-city-icon"><CityLandmarkIcon city={city.slug} className="size-6" /></span>
                    {city.name}
                  </Link>
                ))}
                <Link className="landing-city landing-specialty" to="/cities/minsk/specialty">
                  <span className="landing-city-icon"><Sparkle size={21} weight="fill" aria-hidden /></span>
                  <span>Спешелти <span className="block text-xs font-medium">в Минске</span></span>
                </Link>
              </div>
            </nav>
            {previewItems.length > 0 && (
              <section className="mt-8 sm:mt-12" aria-labelledby="landing-picks-title">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id="landing-picks-title" className="text-xl font-extrabold tracking-tight sm:text-2xl">Подборки CoffeePeek</h3>
                  <Link to="/picks" className="landing-all-picks" aria-label="Все подборки">
                    <span>Все<span className="hidden sm:inline"> подборки</span></span>
                    <ArrowRight size={17} weight="bold" aria-hidden />
                  </Link>
                </div>
                <div className="discovery-picks-strip landing-picks mt-2">
                  {previewItems.map(item => <EditorialCollectionCard key={item.slug} item={item} preview />)}
                </div>
              </section>
            )}
          </div>
        </section>

        <section id="features" className="landing-container landing-feature scroll-mt-24 border-t" style={{ borderColor: c.border }} aria-labelledby="places-title">
          <div>
            <p className="landing-eyebrow">Открывай в приложении</p>
            <h2 id="places-title" className="landing-heading mt-5 font-extended font-bold">
              Твоя следующая чашка — где-то <span className="landing-accent">рядом.</span>
            </h2>
            <p className="landing-description mt-5">Утренний кофе по пути, тихий столик для работы или новое место на выходные. CoffeePeek помогает найти кофейню под твои планы.</p>
            <ul className="mt-6 space-y-3 text-sm sm:text-base">
              {['Кофейни на карте твоего города', 'Адреса, часы работы и меню', 'Любимые места, к которым легко вернуться'].map(text => (
                <li key={text} className="flex items-start gap-3"><AppIcon name="check" size={20} color={brand.primary} className="shrink-0" /><span>{text}</span></li>
              ))}
            </ul>
          </div>
          <div className="flex min-h-[320px] flex-col items-center justify-center overflow-hidden rounded-[28px] border p-8 text-center sm:min-h-[380px]" style={{ borderColor: c.border, background: c.surface }}>
            <Mascot pose="search" size={236} className="max-w-full" />
            <p className="mt-3 text-lg font-bold">Найди своё место.</p>
            <p className="mt-2 max-w-xs text-sm leading-relaxed" style={{ color: c.textSecondary }}>От знакомого маршрута до кофейных открытий в новом городе.</p>
          </div>
        </section>

        <section className="landing-section-border" style={{ borderColor: c.border }} aria-labelledby="memories-title">
          <div className="landing-container landing-feature">
            <div className="lg:order-2">
              <p className="landing-eyebrow">Сохраняй впечатления</p>
              <h2 id="memories-title" className="landing-heading mt-5 font-extended font-bold">
                У каждой чашки <span className="landing-accent">своя история.</span>
              </h2>
              <p className="landing-description mt-5">Отмечай визиты в кофейни, фотографируй напитки и записывай, что понравилось. Твой следующий выбор начнётся с хорошего воспоминания.</p>
              <p className="landing-description mt-4">Делись чекинами и любимыми местами с друзьями. Полученную ссылку можно открыть прямо в браузере.</p>
            </div>
            <div className="flex min-h-[320px] flex-col items-center justify-center overflow-hidden rounded-[28px] border p-8 text-center sm:min-h-[380px] lg:order-1" style={{ borderColor: c.border, background: c.surface }}>
              <Mascot pose="cup" size={236} className="max-w-full" />
              <p className="mt-3 text-lg font-bold">Маленький ритуал. Твоя история.</p>
              <p className="mt-2 max-w-xs text-sm leading-relaxed" style={{ color: c.textSecondary }}>Одна чашка сегодня — ещё одно тёплое воспоминание завтра.</p>
            </div>
          </div>
        </section>

        <section className="landing-section-border" style={{ borderColor: c.border }} aria-labelledby="questions-title">
          <div className="landing-container py-12 lg:py-20">
            <p className="landing-eyebrow">Вопросы и ответы</p>
            <h2 id="questions-title" className="landing-heading mt-5 font-extended font-bold">Всё, что нужно знать.</h2>
            <div className="mt-8 space-y-3">
              {questions.map(question => <details key={question.title} className="landing-question rounded-xl border" style={{ borderColor: c.border }}>
                <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-5 py-4 font-semibold">
                  {question.title}<AppIcon name="add" size={20} className="landing-question-icon shrink-0" />
                </summary>
                <p className="max-w-3xl px-5 pb-5 text-sm leading-relaxed sm:text-base" style={{ color: c.textSecondary }}>{question.answer}</p>
              </details>)}
            </div>
          </div>
        </section>

        <section id="application" className="landing-container scroll-mt-24 pb-12 lg:pb-20" aria-labelledby="application-title">
          <div className="landing-cta rounded-[28px] border px-6 py-12 sm:px-8 lg:py-20" style={{ background: dark.background, color: dark.textPrimary, borderColor: dark.border }}>
            <h2 id="application-title" className="landing-download-title font-extended font-extrabold">Любимые кофейни.<br /><span className="landing-accent">Всегда под рукой.</span></h2>
            <p className="mt-5 max-w-3xl text-base leading-relaxed" style={{ color: dark.textSecondary }}>Возьми CoffeePeek с собой — следующая кофейная история уже ждёт.</p>
            <MobileAppDownload variant="inline" className="mt-8" />
            <Link to="/download" className="landing-link mt-6">Все способы установки <AppIcon name="arrow_forward" size={18} /></Link>
          </div>
        </section>
      </main>
    </div>
  );
};

export default LandingPage;
