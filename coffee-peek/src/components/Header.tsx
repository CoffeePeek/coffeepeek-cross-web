import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { List, X } from './Icon';
import LogoMark, { HEADER_LOGO_SIZE } from './LogoMark';
import Button from './Button';

const navigation = [
  { label: 'Главная', to: '/' },
  { label: 'Приложение', to: '/download' },
  { label: 'Контакты', to: '/support', reloadDocument: true },
];

export default function Header() {
  const { theme } = useTheme();
  const { pathname, key } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const mobileMenu = useRef<HTMLDivElement>(null);
  const dark = theme === 'dark';
  useEffect(() => { mobileMenu.current?.hidePopover(); }, [key]);

  const links = navigation.map(({ label, to, reloadDocument }) => (
    <Link key={to} to={to} reloadDocument={reloadDocument} aria-current={pathname === to ? 'page' : undefined}
      onClick={() => mobileMenu.current?.hidePopover()}
      className={`flex min-h-11 items-center rounded-full px-4 text-sm font-semibold transition-colors ${pathname === to ? 'bg-primary/10 text-primary' : dark ? 'text-stone-300 hover:text-white' : 'text-stone-600 hover:text-stone-950'}`}>
      {label}
    </Link>
  ));

  return <header className={`sticky top-0 z-[1100] border-b pt-[env(safe-area-inset-top)] backdrop-blur-xl ${dark ? 'border-[#3D2F28] bg-[#1A1412]/90' : 'border-stone-200 bg-[#FAFAF9]/90'}`}>
    <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
      <Link to="/" aria-label="CoffeePeek" className="flex min-h-12 shrink-0 items-center gap-2 font-bold tracking-tight">
        <LogoMark size={HEADER_LOGO_SIZE} className="max-sm:max-h-10 max-sm:max-w-10" />
        <span className={`text-base sm:text-xl ${dark ? 'text-white' : 'text-stone-900'}`}>Coffee<span className="text-primary">Peek</span></span>
      </Link>
      <nav className="hidden items-center gap-1 sm:flex" aria-label="Основные разделы">{links}</nav>
      <Button variant="ghost" className="h-11 w-11 rounded-full p-0 sm:hidden" popoverTarget="mobile-navigation"
        aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'} aria-controls="mobile-navigation" aria-expanded={menuOpen}>
        {menuOpen ? <X size={24} /> : <List size={24} />}
      </Button>
    </div>
    <nav ref={mobileMenu} id="mobile-navigation" popover="auto" onToggle={event => setMenuOpen(event.newState === 'open')}
      aria-label="Основная навигация" className={`m-0 w-full border-0 border-b p-4 shadow-xl sm:hidden ${dark ? 'border-[#3D2F28] bg-[#1A1412]' : 'border-stone-200 bg-[#FAFAF9]'}`}
      style={{ inset: 'calc(65px + env(safe-area-inset-top)) 0 auto' }}>{links}</nav>
  </header>;
}
