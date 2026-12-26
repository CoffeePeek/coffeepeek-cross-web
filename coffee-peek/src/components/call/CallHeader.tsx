import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { List, X } from '@phosphor-icons/react';
import LogoMark, { HEADER_LOGO_SIZE } from '../LogoMark';

const links = [
  { href: '#moods', label: 'Подборки' }, { href: '#features', label: 'Приложение' }, { href: '#feed', label: 'Чекины' },
  { href: '#about', label: 'О нас' }, { href: '#faq', label: 'Вопросы' },
];

/** Over the first screen only the menu button shows; the bar slides in once `hero` is scrolled past or the menu opens. */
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
      <Link to="/" aria-label="CoffeePeek">
        <LogoMark size={HEADER_LOGO_SIZE} className="max-sm:max-h-10 max-sm:max-w-10" /><span>Coffee<b>Peek</b></span>
      </Link>
      <button ref={toggle} type="button" aria-expanded={open} aria-controls="call-menu" aria-label={open ? 'Закрыть меню' : 'Открыть меню'} onClick={() => setOpen(value => !value)}>
        {open ? <X size={24} weight="bold" /> : <List size={24} weight="bold" />}
      </button>
    </div>
    <nav id="call-menu" aria-label="Разделы страницы" hidden={!open}>
      {links.map(({ href, label }) => <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>)}
      <Link to="/business">Для бизнеса</Link>
    </nav>
  </header>;
}
