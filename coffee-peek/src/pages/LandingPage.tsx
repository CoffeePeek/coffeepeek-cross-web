import cityCatalog from '../seo/cityCatalog.json';
import React from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useQuery } from '@tanstack/react-query';
import { getEditorialCollections } from '../api/editorialCollections';
import { useAttributionReady } from '../hooks/useAttributionReady';
import { useTheme } from '../contexts/ThemeContext';
import { brand, getThemeColors, shadow } from '../design-system';
import { usePageTitle } from '../hooks/usePageTitle';
import { AppIcon } from '../components/icons';
import { ArrowRight, Compass, MagnifyingGlass, MapTrifold, Sparkle } from '../components/Icon';
import { CityLandmarkIcon } from '../components/discovery/CityLandmarkIcon';
import { EditorialCollectionCard } from '../components/discovery/EditorialCollectionCard';
import '../components/discovery/Discovery.css';
import AppDownloadOptions from '../components/mobile-app/AppDownloadOptions';
import Header from '../components/Header';
import Mascot from '../components/Mascot';
import { APP_DOWNLOAD_URL } from '../utils/appDownload';
import { landingQuestions } from '../content/landingQuestions';
import './LandingPage.css';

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

  const screenshot = (screen: 'shops' | 'map' | 'feed', eager = false) => (
    <img src={`/images/app-screenshots/${screen}-${theme}.webp`} alt="" width={480} height={1041}
      loading={eager ? undefined : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" />
  );

  return (
    <div className="landing-page min-h-screen" style={{
      background: c.background, color: c.textPrimary,
      '--landing-background': c.background, '--landing-border': c.border, '--landing-muted': c.textSecondary, '--landing-surface': c.surface,
      '--landing-accent': brand.primary, '--landing-ink': c.textOnPrimary,
      '--disc-surface': c.surface, '--disc-border': c.border, '--disc-text': c.textPrimary,
      '--disc-muted': c.textSecondary, '--disc-accent': brand.primary,
      '--disc-inset': theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(28,25,23,0.04)',
      '--disc-shadow': shadow.card, '--disc-shadow-hover': shadow.cardHover,
    } as React.CSSProperties}>
      <Header />
      <main id="main-content">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-container landing-hero-grid">
            <div className="landing-hero-copy">
              <h1 id="landing-title" className="landing-title">Хороший кофе.<br />В твоём городе.</h1>
              <p className="landing-hero-text">
                Находи новые кофейни, запоминай любимые чашки и делись открытиями с друзьями. Всё в одном приложении.
              </p>
              <AppDownloadOptions layout="inline" mutedColor={c.textOnPrimary} />
            </div>
            <div className="landing-stage" aria-hidden="true" inert>
              <Mascot pose="bean" size={380} className="landing-stage-mascot" eager />
              <div className="landing-phone">{screenshot('map', true)}</div>
            </div>
          </div>
        </section>

        <section id="explore" aria-labelledby="explore-title">
          <div className="landing-container landing-explore">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="explore-title" className="landing-heading">Выбирай место прямо сейчас</h2>
              <Link to="/roasters" className="landing-link">Все обжарщики</Link>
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

        <section id="features" className="landing-container landing-feature scroll-mt-16" aria-labelledby="places-title">
          <div>
            <h2 id="places-title" className="landing-heading">Твоя следующая чашка — <span className="whitespace-nowrap">где-то</span> рядом</h2>
            <p className="landing-description">Утренний кофе по пути, тихий столик для работы или новое место на выходные. CoffeePeek помогает найти кофейню под твои планы.</p>
            <ul className="landing-list">
              {['Кофейни на карте твоего города', 'Адреса, часы работы и меню', 'Любимые места, к которым легко вернуться'].map(text => (
                <li key={text}><AppIcon name="check" size={20} color={brand.primary} className="shrink-0" /><span>{text}</span></li>
              ))}
            </ul>
          </div>
          <div className="landing-screen landing-screen-shops" aria-hidden="true" inert>
            <Mascot pose="search" size={250} className="landing-screen-mascot" />
            <div className="landing-screen-crop">{screenshot('shops')}</div>
          </div>
        </section>

        <section className="landing-container landing-feature landing-feature-reverse" aria-labelledby="memories-title">
          <div>
            <h2 id="memories-title" className="landing-heading">У каждой чашки своя история</h2>
            <p className="landing-description">Отмечай визиты в кофейни, фотографируй напитки и записывай, что понравилось. Следующий выбор начнётся с хорошего воспоминания.</p>
            <p className="landing-description">Делись чекинами и любимыми местами с друзьями. Полученную ссылку можно открыть прямо в браузере.</p>
          </div>
          <div className="landing-screen landing-screen-feed" aria-hidden="true" inert>
            <div className="landing-screen-crop">{screenshot('feed')}</div>
            <Mascot pose="cup" size={250} className="landing-screen-mascot" />
          </div>
        </section>

        <section className="landing-container landing-faq" aria-labelledby="questions-title">
          <h2 id="questions-title" className="landing-heading">Вопросы и ответы</h2>
          <div>
            {landingQuestions.map(question => <details key={question.title} className="landing-question">
              <summary>{question.title}<AppIcon name="add" size={20} className="landing-question-icon shrink-0" /></summary>
              <p>{question.answer}</p>
            </details>)}
          </div>
        </section>

        <section id="application" className="landing-container landing-install scroll-mt-16" aria-labelledby="application-title">
          <Mascot pose="dance" size={260} className="landing-install-mascot" />
          <div className="landing-install-panel">
            <div>
              <h2 id="application-title" className="landing-install-title">Любимые кофейни.<br />Всегда под рукой.</h2>
              <AppDownloadOptions layout="inline" className="mt-8" />
              <Link to="/download" className="landing-link">Все способы установки</Link>
            </div>
            <div className="landing-qr">
              <div><QRCodeSVG value={APP_DOWNLOAD_URL} size={168} title="QR-код для установки CoffeePeek" /></div>
              <p>Наведи камеру телефона, чтобы установить приложение</p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default LandingPage;
