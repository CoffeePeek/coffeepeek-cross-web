import type { CSSProperties } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { brand, getThemeColors } from '../design-system';
import { usePageTitle } from '../hooks/usePageTitle';
import Header from '../components/Header';
import Mascot from '../components/Mascot';
import { AppIcon } from '../components/icons';
import business from '../content/business.json';
import './BusinessPage.css';

export function businessRequestHref(kind: 'кофейне' | 'обжарщику' | 'бизнесу' = 'бизнесу') {
  return `mailto:${business.email}?subject=${encodeURIComponent(`Доступ к ${kind} в CoffeePeek`)}&body=${encodeURIComponent(business.requestBody)}`;
}

function FeatureList({ items }: { items: typeof business.cafes.features }) {
  return <ul className="business-features">
    {items.map(item => <li key={item.title}>
      <AppIcon name={item.icon} size={24} className="business-feature-icon" />
      <div><h3>{item.title}</h3><p>{item.text}</p></div>
    </li>)}
  </ul>;
}

export default function BusinessPage() {
  usePageTitle(business.title, { description: business.description, canonicalPath: '/business' });
  const { theme } = useTheme();
  const c = getThemeColors(theme);

  return <div className="business-page" style={{
    background: c.background, color: c.textPrimary,
    '--business-muted': c.textSecondary, '--business-border': c.border,
    '--business-surface': c.surface, '--business-accent': brand.primary,
    '--business-accent-hover': brand.primaryHover,
  } as CSSProperties}>
    <Header />
    <main id="main-content">
      <section className="business-container business-hero" aria-labelledby="business-title">
        <div>
          <p className="business-eyebrow">CoffeePeek для бизнеса</p>
          <h1 id="business-title" className="font-extended">{business.heading[0]}<br /><span>{business.heading[1]}</span></h1>
          <p className="business-description">{business.intro}</p>
          <div className="business-hero-actions">
            <a href="#access" className="business-button">Получить доступ</a>
            <a href="#cafes" className="business-text-link">Что можно менять</a>
          </div>
          <p className="business-note">Для владельцев кофеен и обжарщиков</p>
        </div>
        <div className="business-illustration" aria-label="Информация о бизнесе, которой можно управлять">
          <div className="business-orbit" aria-hidden="true" />
          <div className="business-profile-preview">
            <p className="business-preview-label"><AppIcon name="store" size={20} />Страница вашего бизнеса</p>
            <div className="business-preview-photo"><img src="/images/drinks/cappuccino.jpg" alt="" width={640} height={640} fetchPriority="high" /></div>
            <div className="business-preview-content">
              <p className="business-preview-heading">Всё важное — от вас</p>
              {['Название и описание', 'Расположение и контакты', 'Фотографии'].map(text => <div className="business-preview-row" key={text}><span>{text}</span><AppIcon name="edit" size={18} /></div>)}
            </div>
          </div>
          <Mascot pose="laptop" size={240} className="business-hero-mascot" eager />
        </div>
      </section>

      <nav className="business-container business-audiences" aria-label="Возможности для бизнеса">
        <a href="#cafes"><AppIcon name="store" size={22} />Кофейням</a>
        <a href="#roasters"><AppIcon name="coffee" size={22} />Обжарщикам</a>
        <a href="#access"><AppIcon name="verified" size={22} />Как получить доступ</a>
      </nav>

      <section id="cafes" className="business-container business-section business-cafes" aria-labelledby="cafes-title">
        <div className="business-section-intro">
          <p className="business-eyebrow">{business.cafes.title}</p>
          <h2 id="cafes-title" className="font-extended">{business.cafes.heading}</h2>
          <p className="business-description">{business.cafes.intro}</p>
          <a className="business-text-link" href={businessRequestHref('кофейне')}>Запросить доступ к кофейне</a>
        </div>
        <FeatureList items={business.cafes.features} />
      </section>

      <section id="roasters" className="business-roasters" aria-labelledby="roasters-title">
        <div className="business-container business-section">
          <div className="business-section-intro">
            <p className="business-eyebrow">{business.roasters.title}</p>
            <h2 id="roasters-title" className="font-extended">{business.roasters.heading}</h2>
            <p className="business-description">{business.roasters.intro}</p>
            <a className="business-text-link" href={businessRequestHref('обжарщику')}>Запросить доступ обжарщику</a>
            <Mascot pose="bean" size={168} className="business-roaster-mascot" />
          </div>
          <FeatureList items={business.roasters.features} />
        </div>
      </section>

      <section id="access" className="business-container business-access" aria-labelledby="access-title">
        <div className="business-access-heading">
          <p className="business-eyebrow">Начнём со знакомства</p>
          <h2 id="access-title" className="font-extended">Как получить доступ</h2>
          <p className="business-description">Управление начинается с подтверждения связи с бизнесом.</p>
        </div>
        <ol className="business-steps">
          {business.steps.map(step => <li key={step.title}><h3>{step.title}</h3><p>{step.text}</p></li>)}
        </ol>
        <div className="business-contact">
          <div><h3>Готовы управлять своей страницей?</h3><p>Запросите доступ по email. В письме уже будут подсказки, что указать.</p></div>
          <a href={businessRequestHref()} className="business-button"><AppIcon name="mail" size={20} />Написать нам</a>
          <p className="business-contact-fallback">{business.email} · Если почта не открывается, используйте <a href="/support">форму поддержки</a>.</p>
        </div>
      </section>

      <section className="business-container business-faq" aria-labelledby="business-faq-title">
        <h2 id="business-faq-title" className="font-extended">Частые вопросы</h2>
        <div>{business.questions.map(question => <details className="business-question" key={question.title}>
          <summary>{question.title}<AppIcon name="add" size={22} /></summary>
          <p>{question.answer}</p>
        </details>)}</div>
      </section>
    </main>
  </div>;
}
