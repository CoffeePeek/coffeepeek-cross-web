import React, { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { telegramSession } from '../../utils/telegram';
import { ArrowLeft, Menu, Moon, PanelLeftOpen, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { useUser } from '../../contexts/UserContext';
import { cn } from '../../lib/utils';
import { Button } from '../ui/Button';
import { getPrimaryNavigation } from './primaryNavigation';

interface HeaderProps {
  title: string;
  onToggleSidebar: () => void;
  sidebarExpanded: boolean;
  hideBorder?: boolean;
  moderationBadges: Record<string, number>;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  onToggleSidebar,
  sidebarExpanded,
  hideBorder,
  moderationBadges,
}) => {
  const { isDark, toggleTheme } = useTheme();
  const { isAdmin, isModerator } = useUser();
  const { pathname } = useLocation();
  const navigation = useRef<HTMLElement>(null);
  const links = getPrimaryNavigation({ isAdmin, isModerator });

  useEffect(() => {
    const container = navigation.current;
    const active = container?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!container || !active) return;
    const revealActiveLink = () => {
      const bounds = container.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      // Scroll only the navigation strip, keeping the page and shell in place.
      if (item.left < bounds.left) container.scrollBy({ left: item.left - bounds.left - 4 });
      else if (item.right > bounds.right) container.scrollBy({ left: item.right - bounds.right + 4 });
    };
    revealActiveLink();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(revealActiveLink);
    observer.observe(container);
    return () => observer.disconnect();
  }, [pathname, isAdmin, isModerator]);

  return (
    <header
      className={[
        'h-16 bg-white/95 dark:bg-surface-dark/95 backdrop-blur flex items-center px-3 sm:px-5 gap-2 sm:gap-4 shrink-0 pt-[env(safe-area-inset-top)]',
        hideBorder ? '' : 'border-b border-border-light dark:border-border-dark',
      ].join(' ')}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        id="admin-menu-toggle"
        onClick={onToggleSidebar}
        className="-ml-1 shrink-0"
        aria-label={sidebarExpanded ? 'Закрыть меню' : 'Открыть меню'}
        aria-expanded={sidebarExpanded}
        aria-controls="admin-sidebar"
      >
        {sidebarExpanded ? <Menu className="h-5 w-5" /> : <PanelLeftOpen className="h-5 w-5" />}
      </Button>

      {title && <h1 className="sr-only">{title}</h1>}
      <nav ref={navigation} aria-label="Частые разделы" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain py-1 [scrollbar-width:thin]">
        {telegramSession && isModerator && (
          <NavLink to="/telegram" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg bg-primary/15 px-3 text-sm font-medium">
            <ArrowLeft size={16} /> К заявкам
          </NavLink>
        )}
        {links.map(({ path, label, icon: Icon }) => {
          const count = moderationBadges[path] ?? 0;
          return <NavLink key={path} to={path}
            aria-label={count > 0 ? `${label}, ожидают проверки: ${count}` : label}
            title={count > 0 ? `${label} (${count})` : label}
            className={({ isActive }) => cn(
              'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus',
              isActive ? 'bg-primary text-stone-950 shadow-sm' : 'text-text-muted hover:bg-stone-100 hover:text-text-main dark:text-stone-400 dark:hover:bg-white/10 dark:hover:text-white',
            )}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            <span>{label}</span>
            {count > 0 && <span aria-hidden className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold tabular-nums text-white">{count > 99 ? '99+' : count}</span>}
          </NavLink>;
        })}
      </nav>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={toggleTheme}
        aria-label="Переключить тему"
        className="shrink-0"
      >
        {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </Button>
    </header>
  );
};
