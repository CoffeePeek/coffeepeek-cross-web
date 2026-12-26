import { useRef, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, BookmarkSimple, Coffee, MapPin, MapTrifold, NavigationArrow, PaperPlaneTilt, Star, Storefront, type Icon } from '@phosphor-icons/react';
import { useTheme } from '../contexts/ThemeContext';
import { brand, getThemeColors, semantic } from '../design-system';
import { useAttributionReady } from '../hooks/useAttributionReady';
import { usePageTitle } from '../hooks/usePageTitle';
import { landingQuestions } from '../content/landingQuestions';
import { AppIcon } from '../components/icons';
import Gear from '../components/Gear';
import Header from '../components/Header';
import AppDownloadButton from '../components/mobile-app/AppDownloadButton';
import VideoSlot from '../components/VideoSlot';
import City from '../components/call/City';
import CallCollections from '../components/call/CallCollections';
import CallNumbers from '../components/call/CallNumbers';
import CallCheckIns from '../components/call/CallCheckIns';
import './HomePage.css';

function Bubble({ mine = false, children }: { mine?: boolean; children: ReactNode }) {
  return <span className={`call-bubble ${mine ? 'is-mine' : ''}`}>{children}</span>;
}

function PlaceCard() {
  return <span className="call-place">
    <img src="/images/call/cafe-small.webp" alt="" width={168} height={155} />
    <span><strong>Why Knot?</strong><span>ул. Володарского, 21</span></span>
  </span>;
}

/** Things around the headline. Position lives in CSS by name, and so does which few of them sway. */
const floaters: { name: string; content: ReactNode }[] = [
  { name: 'cup', content: <Gear name="cup" lazy={false} /> },
  { name: 'chemex', content: <Gear name="chemex" lazy={false} /> },
  { name: 'cezve', content: <Gear name="cezve" lazy={false} /> },
  { name: 'v60', content: <Gear name="v60" lazy={false} /> },
  { name: 'moka', content: <Gear name="moka" lazy={false} /> },
  { name: 'aeropress', content: <Gear name="aeropress" lazy={false} /> },
  { name: 'bag', content: <Gear name="bag" lazy={false} /> },
  { name: 'bean-1', content: <Gear name="bean" lazy={false} /> },
  { name: 'bean-2', content: <Gear name="bean-side" lazy={false} /> },
  { name: 'bean-3', content: <Gear name="bean" lazy={false} /> },
];

function Phone({ icon: StepIcon, title, text, label, children }: { icon: Icon; title: string; text: string; label: string; children: ReactNode }) {
  return <li>
    <VideoSlot className="call-phone" label={label}>{children}</VideoSlot>
    <h3><StepIcon size={24} weight="fill" aria-hidden="true" />{title}</h3>
    <p>{text}</p>
  </li>;
}

function Screen({ name, className = '' }: { name: string; className?: string }) {
  const { theme } = useTheme();
  return <img className={`call-screen ${className}`} src={`/images/app-screenshots/${name}-${theme}.webp`} alt="" width={480} height={1041} loading="lazy" />;
}

export default function HomePage() {
  useAttributionReady();
  usePageTitle('CoffeePeek — кофейни Минска и Беларуси: карта, меню и отзывы', {
    description: 'CoffeePeek — мобильное приложение и гид по кофейням Минска и Беларуси. Карта кофеен, адреса, фотографии, часы работы, впечатления и меню, где оно указано.',
  });
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const hero = useRef<HTMLElement>(null);
  const story = useRef<HTMLOListElement>(null);

  const step = (direction: number) => {
    const list = story.current;
    const card = list?.querySelector('li');
    if (!list || !card) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollBy({ left: direction * (card.offsetWidth + parseFloat(getComputedStyle(list).columnGap)), behavior: still ? 'auto' : 'smooth' });
  };

  return <div className="call-page" style={{
    '--call-background': c.background, '--call-surface': c.surface, '--call-border': c.border,
    '--call-text': c.textPrimary, '--call-muted': c.textSecondary, '--call-ink': c.textOnPrimary,
    '--call-accent': brand.primary, '--call-accent-hover': brand.primaryHover, '--call-success': semantic.success,
  } as CSSProperties}>
    <Header hero={hero} />
    <main id="main-content">
      <section ref={hero} className="call-hero" aria-labelledby="call-title">
        <City className="call-city" />
        <div aria-hidden="true">
          {floaters.map(({ name, content }) => <div key={name} className={`call-floater is-${name}`}>{content}</div>)}
        </div>
        <div className="call-hero-copy">
          <h1 id="call-title">
            <img src="/images/call/word-1280.webp" srcSet="/images/call/word-720.webp 720w, /images/call/word-1280.webp 1280w"
              sizes="(max-width: 767px) 335px, 640px" alt="CoffeePeek" width={1280} height={728} fetchPriority="high" draggable={false} />
          </h1>
          <p>спешелти кофе рядом.</p>
          <AppDownloadButton className="call-button" />
        </div>
      </section>

      <div id="moods"><CallCollections /></div>
      <CallNumbers />

      <section id="features" className="call-story" aria-labelledby="story-title">
        <div className="call-story-head">
          <h2 id="story-title">находи лучшие места.</h2>
          <div>
            <button type="button" onClick={() => step(-1)} aria-label="Предыдущий экран"><ArrowLeft size={20} /></button>
            <button type="button" onClick={() => step(1)} aria-label="Следующий экран"><ArrowRight size={20} /></button>
          </div>
        </div>
        <ol ref={story} tabIndex={0} aria-label="Экраны приложения">
          <Phone icon={Coffee} title="выбери." text="подборки, новые места и обжарщики города." label="Поиск кофеен">
            <Screen name="shops" />
          </Phone>
          <Phone icon={MapTrifold} title="найди." text="все кофейни вокруг на одной карте." label="Карта кофеен">
            <Screen name="map" />
            <i className="call-tap" />
          </Phone>
          <Phone icon={Storefront} title="загляни." text="фото, часы и оценки ещё до визита." label="Страница кофейни">
            <div className="call-shop">
              <img src="/images/call/cafe-small.webp" alt="" width={168} height={155} loading="lazy" />
              <div>
                <strong>Why Knot?</strong>
                <p className="call-open">Открыто</p>
                <p><MapPin weight="fill" />ул. Володарского, 21</p>
                <p><Star weight="fill" />4.9, 8 оценок</p>
                <span className="call-route"><NavigationArrow weight="fill" />Маршрут</span>
                <div className="call-shop-photos">{['cups', 'beans', 'bar', 'takeaway'].map(name =>
                  <img key={name} src={`/images/call/${name}.webp`} alt="" width={200} height={200} loading="lazy" />)}</div>
              </div>
            </div>
          </Phone>
          <Phone icon={PaperPlaneTilt} title="позови." text="ссылка откроется даже без приложения." label="Отправка кофейни в чат">
            <div className="call-phone-chat">
              <Bubble mine>кофе?</Bubble>
              <Bubble mine><PlaceCard /></Bubble>
              <Bubble>о, давно туда хочу</Bubble>
              <Bubble>буду через 15 минут</Bubble>
            </div>
          </Phone>
          <Phone icon={BookmarkSimple} title="запомни." text="отметь визит, и любимый фильтр не потеряется." label="Чекины в ленте">
            <Screen name="feed" className="call-pan" />
          </Phone>
        </ol>
      </section>

      <div id="feed"><CallCheckIns /></div>

      <section id="about" className="call-about" aria-labelledby="about-title">
        <div aria-hidden="true"><Gear name="chemex" /><Gear name="bag" /><Gear name="portafilter" /><Gear name="bean" /></div>
        <Gear name="library" />
        <h2 id="about-title">о нас.</h2>
        <div className="call-about-text">
          <p>мы из минска. идея coffeepeek появилась в 2023 году, когда её автор работал бариста и искал своих: тех, с кем можно говорить о кофе часами.</p>
          <p>где сейчас лучший флэт-уайт? кто стоит за баром? что за зерно в помоле, какое меню, на каком оборудовании готовят? куда точно стоит зайти?</p>
          <p>хотелось одного места, где на это ответят. где можно показать свою пачку, рассказать про свой кофе и поделиться тем, что знаешь.</p>
          <p>такого места не нашлось, поэтому мы делаем его сами.</p>
        </div>
      </section>

      <section id="faq" className="call-faq" aria-labelledby="faq-title">
        <h2 id="faq-title">частые вопросы.</h2>
        <div>{landingQuestions.map(question => <details key={question.title}>
          <summary>{question.title}<AppIcon name="add" size={20} className="shrink-0" /></summary>
          <p>{question.answer}</p>
        </details>)}</div>
      </section>
    </main>
  </div>;
}
