import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { List, X } from '@phosphor-icons/react';
import AppDownloadButton from './mobile-app/AppDownloadButton';
import AppDownloadTrigger from './mobile-app/AppDownloadTrigger';
import ThemeToggle from './ThemeToggle';
import Wordmark from './Wordmark';

const pages = [
  { to: '/search', label: 'поиск', paths: ['/search', '/shops', '/cities'] },
  { to: '/map', label: 'карта', paths: ['/map'] },
  { to: '/picks', label: 'подборки', paths: ['/picks'] },
  { to: '/roasters', label: 'обжарщики', paths: ['/roasters'] },
  { to: '/business', label: 'для бизнеса', paths: ['/business'] },
];
const sections = [{ to: '#feed', label: 'чекины' }, { to: '#about', label: 'о нас' }, { to: '#faq', label: 'вопросы' }];

/**
 * The bar of every page. With `hero` it lies over the first screen instead: phones see only the menu button there,
 * and the background comes in once `hero` is scrolled past.
 */
export default function Header({ hero }: { hero?: RefObject<HTMLElement | null> }) {
  const { pathname, key } = useLocation();
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [past, setPast] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!hero?.current) return;
    const observer = new IntersectionObserver(([entry]) => setPast(!entry.isIntersecting), { rootMargin: '-64px 0px 0px' });
    observer.observe(hero.current);
    return () => observer.disconnect();
  }, [hero]);

  useEffect(() => {
    if (!open) return;
    const press = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    const pointer = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('keydown', press);
    document.addEventListener('pointerdown', pointer);
    return () => {
      document.removeEventListener('keydown', press);
      document.removeEventListener('pointerdown', pointer);
    };
  }, [open]);

  const link = ({ to, label, paths }: (typeof pages)[number]) => <Link key={to} to={to} onClick={() => setOpen(false)}
    aria-current={paths.some(path => pathname === path || pathname.startsWith(`${path}/`)) ? 'page' : undefined}>{label}</Link>;

  return <header ref={root} className={`site-header ${hero ? 'is-over-hero' : ''} ${!hero || past || open ? 'is-shown' : ''}`}>
    <div>
      <Link to="/" aria-label="CoffeePeek" className="site-header-logo"><Wordmark /></Link>
      <nav id="site-menu" aria-label="Разделы сайта" className={open ? 'is-open' : undefined}>
        {pages.slice(0, -1).map(link)}
        {hero && sections.map(({ to, label }) => <a key={to} href={to} onClick={() => setOpen(false)}>{label}</a>)}
        {pages.slice(-1).map(link)}
        <span className="site-header-theme"><ThemeToggle size={44} /></span>
      </nav>
      <span className="site-header-theme is-bar"><ThemeToggle size={44} /></span>
      {hero ? <AppDownloadButton className="site-header-download" /> : <AppDownloadTrigger resetKey={key} className="site-header-download" />}
      <button ref={toggle} type="button" className="site-header-menu" aria-expanded={open} aria-controls="site-menu" aria-label={open ? 'Закрыть меню' : 'Открыть меню'} onClick={() => setOpen(value => !value)}>
        {open ? <X size={24} weight="bold" /> : <List size={24} weight="bold" />}
      </button>
    </div>
  </header>;
}
