import React from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useAttributionReady } from '../hooks/useAttributionReady';
import { useTheme } from '../contexts/ThemeContext';
import { brand, getThemeColors } from '../design-system';
import { usePageTitle } from '../hooks/usePageTitle';
import { AppIcon } from '../components/icons';
import AppDownloadOptions from '../components/mobile-app/AppDownloadOptions';
import Header from '../components/Header';
import Mascot from '../components/Mascot';
import { APP_DOWNLOAD_URL } from '../utils/appDownload';
import { landingQuestions } from '../content/landingQuestions';
import './LandingPage.css';

const LandingPage: React.FC = () => {
  useAttributionReady();
  usePageTitle('Кофейный гид и впечатления о кофе', {
    description: 'CoffeePeek — приложение для поиска кофеен и сохранения кофейных впечатлений. Любимые места, карта города и чекины — всегда под рукой.',
  });
  const { theme } = useTheme();
  const c = getThemeColors(theme);

  const screenshot = (screen: 'shops' | 'map' | 'feed', eager = false) => (
    <img src={`/images/app-screenshots/${screen}-${theme}.webp`} alt="" width={480} height={1041}
      loading={eager ? undefined : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" />
  );

  return (
    <div className="landing-page min-h-screen" style={{
      background: c.background, color: c.textPrimary,
      '--landing-background': c.background, '--landing-border': c.border, '--landing-muted': c.textSecondary, '--landing-surface': c.surface,
      '--landing-accent': brand.primary, '--landing-ink': c.textOnPrimary,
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
