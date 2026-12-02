import { Link, useLocation } from 'react-router-dom';
import { useTheme } from '../contexts/ThemeContext';
import LogoMark, { HEADER_LOGO_SIZE } from './LogoMark';
import AppDownloadTrigger from './mobile-app/AppDownloadTrigger';

export default function Header() {
  const { theme } = useTheme();
  const { key } = useLocation();
  const dark = theme === 'dark';

  return <header className={`sticky top-0 z-[1100] border-b pt-[env(safe-area-inset-top)] backdrop-blur-xl ${dark ? 'border-[#3D2F28] bg-[#1A1412]/90' : 'border-stone-200 bg-[#FAFAF9]/90'}`}>
    <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
      <Link to="/" aria-label="CoffeePeek" className="flex min-h-12 shrink-0 items-center gap-2 font-bold tracking-tight">
        <LogoMark size={HEADER_LOGO_SIZE} className="max-sm:max-h-10 max-sm:max-w-10" />
        <span className={`text-base sm:text-xl ${dark ? 'text-white' : 'text-stone-900'}`}>Coffee<span className="text-primary">Peek</span></span>
      </Link>
      <nav className="flex items-center gap-2 sm:gap-3" aria-label="Основные разделы">
        <AppDownloadTrigger resetKey={key} />
      </nav>
    </div>
  </header>;
}
