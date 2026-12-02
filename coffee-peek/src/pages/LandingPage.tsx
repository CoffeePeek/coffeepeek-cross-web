import React from 'react';
import { Link } from 'react-router-dom';
import { useAttributionReady } from '../hooks/useAttributionReady';
import { useTheme } from '../contexts/ThemeContext';
import { brand, card, dark, getThemeColors, shadow } from '../design-system';
import { usePageTitle } from '../hooks/usePageTitle';
import { AppIcon } from '../components/icons';
import { MobileAppDownload } from '../components/mobile-app';
import Header from '../components/Header';
import Mascot from '../components/Mascot';
import './LandingPage.css';

const appScreenshots = ['shops', 'map', 'feed'] as const;
const questions = [
  { title: 'Что такое CoffeePeek?', answer: 'CoffeePeek — приложение для тех, кто любит кофе. Находи кофейни на карте, сохраняй любимые места и делись впечатлениями от каждой чашки.' },
  { title: 'Где искать кофейни и оставлять чекины?', answer: 'В приложении CoffeePeek. Установи его на телефон, чтобы открыть карту, выбрать место и сохранить свой визит.' },
  { title: 'Можно открыть ссылку без приложения?', answer: 'Да. Ссылки на кофейни, чекины и публичные профили открываются в браузере. Можно посмотреть, чем с тобой поделились, и отправить ссылку друзьям.' },
  { title: 'Нужна ли регистрация?', answer: 'Открытые страницы по ссылке можно смотреть без аккаунта. Чтобы сохранять любимые места и делиться своими впечатлениями, войди в аккаунт в приложении.' },
];

const LandingPage: React.FC = () => {
  useAttributionReady();
  usePageTitle('Кофейный гид и впечатления о кофе', {
    description: 'CoffeePeek — приложение для поиска кофеен и сохранения кофейных впечатлений. Любимые места, карта города и чекины — всегда под рукой.',
  });
  const { theme } = useTheme();
  const c = getThemeColors(theme);

  return (
    <div className="landing-page min-h-screen" style={{
      background: c.background, color: c.textPrimary,
      '--landing-border': c.border, '--landing-muted': c.textSecondary,
      '--landing-accent': brand.primary, '--landing-radius': `${card.borderRadius}px`,
      '--landing-shadow': shadow.card, '--landing-device': dark.background,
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
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link to="/download" className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[14px] px-6 text-[15px] font-bold transition-opacity hover:opacity-90" style={{ background: brand.primary, color: dark.textOnPrimary }}>
                Скачать приложение <AppIcon name="arrow_forward" size={18} />
              </Link>
              <a href="#features" className="landing-link justify-center px-3">Узнать больше</a>
            </div>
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
