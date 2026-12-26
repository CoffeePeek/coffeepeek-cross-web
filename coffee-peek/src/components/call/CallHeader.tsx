import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { List, X } from '@phosphor-icons/react';
import AppDownloadButton from '../mobile-app/AppDownloadButton';
import Wordmark from '../Wordmark';

const links = [
  { to: '/search', label: 'поиск' }, { to: '/map', label: 'карта' }, { to: '/picks', label: 'подборки' }, { to: '/roasters', label: 'обжарщики' },
  { to: '#feed', label: 'чекины' }, { to: '#about', label: 'о нас' }, { to: '#faq', label: 'вопросы' }, { to: '/business', label: 'для бизнеса' },
];

/**
 * Phones: only the menu button over the first screen, the bar slides in once `hero` is scrolled past or the menu opens.
 * Desktop: every link and the download button are always there, and the bar gets its background after `hero`.
 */
export default function CallHeader({ hero }: { hero: RefObject<HTMLElement | null> }) {
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [past, setPast] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!hero.current) return;
    const observer = new IntersectionObserver(([entry]) => setPast(!entry.isIntersecting), { rootMargin: '-64px 0px 0px' });
    observer.observe(hero.current);
    return () => observer.disconnect();
  }, [hero]);

  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    const press = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', press);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', press);
    };
  }, [open]);

  return <header ref={root} className={`call-header ${past || open ? 'is-shown' : ''}`}>
    <div>
      <Link to="/" aria-label="CoffeePeek" className="call-logo"><Wordmark /></Link>
      <nav id="call-menu" aria-label="Разделы сайта" className={open ? 'is-open' : undefined}>
        {links.map(({ to, label }) => to.startsWith('#')
          ? <a key={to} href={to} onClick={() => setOpen(false)}>{label}</a>
          : <Link key={to} to={to}>{label}</Link>)}
      </nav>
      <AppDownloadButton className="call-header-download" />
      <button ref={toggle} type="button" aria-expanded={open} aria-controls="call-menu" aria-label={open ? 'Закрыть меню' : 'Открыть меню'} onClick={() => setOpen(value => !value)}>
        {open ? <X size={24} weight="bold" /> : <List size={24} weight="bold" />}
      </button>
    </div>
  </header>;
}
