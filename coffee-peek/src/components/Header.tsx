import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import { brand, getThemeColors } from '../design-system';
import LogoMark, { HEADER_LOGO_SIZE } from './LogoMark';
import ThemeToggle from './ThemeToggle';
import AppDownloadTrigger from './mobile-app/AppDownloadTrigger';
import { Compass, List, MagnifyingGlass, MapTrifold, Storefront, X } from './Icon';

const primaryNav = [
  {
    to: '/search',
    label: 'Поиск',
    icon: MagnifyingGlass,
    isActive: (path: string) =>
      path === '/search' || path === '/shops' || path === '/roasters' || path.startsWith('/roasters/'),
  },
  {
    to: '/picks',
    label: 'Подборки',
    icon: Compass,
    isActive: (path: string) => path === '/picks' || path.startsWith('/picks/'),
  },
  {
    to: '/map',
    label: 'Карта',
    icon: MapTrifold,
    isActive: (path: string) => path === '/map',
  },
] as const;

const mobileNav = [
  { to: '/search', label: 'Поиск кофеен', icon: MagnifyingGlass },
  { to: '/picks', label: 'Подборки CoffeePeek', icon: Compass },
  { to: '/map', label: 'Карта кофеен', icon: MapTrifold },
  { to: '/roasters', label: 'Обжарщики', icon: Storefront },
];

export default function Header() {
  const { theme } = useTheme();
  const { pathname, key } = useLocation();
  const dark = theme === 'dark';
  const c = getThemeColors(theme);
  const [menuOpen, setMenuOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (menuOpen) {
      if (!dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
      const overflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        if (dialog.open && typeof dialog.close === 'function') dialog.close();
        document.body.style.overflow = overflow;
      };
    }
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
  }, [menuOpen]);

  return (
    <header
      className={`sticky top-0 z-[1100] border-b pt-[env(safe-area-inset-top)] backdrop-blur-xl ${
        dark ? 'border-[#3D2F28] bg-[#1A1412]/90' : 'border-stone-200 bg-[#FAFAF9]/90'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          aria-label="CoffeePeek"
          className="flex min-h-12 shrink-0 items-center gap-2 font-bold tracking-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EAB308]"
        >
          <LogoMark size={HEADER_LOGO_SIZE} className="max-sm:max-h-10 max-sm:max-w-10" />
          <span className={`text-base sm:text-xl ${dark ? 'text-white' : 'text-stone-900'}`}>
            Coffee<span className="text-primary">Peek</span>
          </span>
        </Link>

        <nav
          aria-label="Основные разделы"
          className={`hidden items-center gap-1 rounded-full border p-1 backdrop-blur-md lg:flex ${
            dark ? 'border-[#3D2F28] bg-[#2D241F]/80' : 'border-stone-200 bg-white/85'
          }`}
        >
          {primaryNav.map(({ to, label, icon: Icon, isActive }) => {
            const active = isActive(pathname);
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EAB308] ${
                  active
                    ? 'bg-[#EAB308] text-[#1A1412]'
                    : dark
                      ? 'text-[#A39E93] hover:bg-white/5 hover:text-white'
                      : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                <Icon size={17} weight={active ? 'fill' : 'regular'} aria-hidden />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:block">
            <ThemeToggle size={40} />
          </div>
          <AppDownloadTrigger resetKey={key} />
          <button
            type="button"
            aria-label="Открыть меню"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-dialog"
            onClick={() => setMenuOpen(true)}
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border p-0 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EAB308] lg:hidden ${
              dark
                ? 'border-[#3D2F28] bg-[#2D241F]/80 text-white hover:border-[#EAB308]'
                : 'border-stone-200 bg-white text-stone-900 hover:border-[#EAB308]'
            }`}
          >
            <List size={22} aria-hidden />
          </button>
        </div>
      </div>

      <dialog
        id="mobile-nav-dialog"
        ref={dialogRef}
        aria-labelledby={titleId}
        onCancel={event => {
          event.preventDefault();
          setMenuOpen(false);
        }}
        onClick={event => {
          if (event.target === event.currentTarget) setMenuOpen(false);
        }}
        style={{
          background: c.surface,
          color: c.textPrimary,
          borderColor: c.border,
        }}
        className="m-auto w-[calc(100%-32px)] max-w-md rounded-[28px] border p-0 shadow-2xl backdrop:bg-black/55 backdrop:backdrop-blur-sm max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:rounded-t-[28px]"
      >
        <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: c.border }}>
          <h2 id={titleId} className="text-lg font-extrabold tracking-tight">
            Разделы CoffeePeek
          </h2>
          <button
            type="button"
            aria-label="Закрыть меню"
            onClick={() => setMenuOpen(false)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]"
            style={{ borderColor: c.border, color: c.textPrimary }}
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        <nav aria-label="Мобильное меню" className="space-y-1.5 p-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
          {mobileNav.map(({ to, label, icon: Icon }) => {
            const active = pathname === to || (to !== '/roasters' && pathname.startsWith(`${to}/`));
            return (
              <Link
                key={to}
                to={to}
                onClick={() => setMenuOpen(false)}
                aria-current={active ? 'page' : undefined}
                className="flex min-h-12 items-center gap-3 rounded-2xl px-4 text-base font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]"
                style={{
                  background: active ? `${brand.primary}20` : 'transparent',
                  color: active ? brand.primary : c.textPrimary,
                }}
              >
                <Icon size={21} weight={active ? 'fill' : 'regular'} color={active ? brand.primary : c.textSecondary} aria-hidden />
                <span>{label}</span>
              </Link>
            );
          })}
          <div className="mt-3 flex items-center justify-between border-t pt-4" style={{ borderColor: c.border }}>
            <div className="flex flex-wrap gap-3 text-sm font-medium" style={{ color: c.textSecondary }}>
              <Link to="/business" onClick={() => setMenuOpen(false)} className="inline-flex min-h-11 items-center px-2 hover:underline">
                Для бизнеса
              </Link>
              <a href="/support" className="inline-flex min-h-11 items-center px-2 hover:underline">
                Поддержка
              </a>
            </div>
            <ThemeToggle size={44} />
          </div>
        </nav>
      </dialog>
    </header>
  );
}
