import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useUser } from '../../contexts/UserContext';
import { useModerationBadges } from '../../hooks/useModerationBadges';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { Button } from '../ui/Button';
import { TelegramMobileNavigation } from './TelegramMobileNavigation';
import { ErrorBoundary } from '../ErrorBoundary';

const ROUTE_TITLES: Record<string, string> = {
  '/acquisition': 'Источники и ссылки',
  '/ownership-claims': 'Заявки на владение',
  '/ownership-changes': 'История доступа',
  '/coffees': 'Кофе',
  '/coffee-import': 'Импорт кофе',
  '/roaster-tags': 'Теги обжарщиков',
  '/coffee-filter-values': 'Характеристики кофе',
  '/telegram': 'Модерация',
  '/dashboard': 'Обзор',
  '/coffee-shops': 'Кофейни',
  '/map': 'Карта',
  '/shop-change-requests': 'Правки кофеен',
  '/shops': 'Заявки на кофейни',
  '/check-ins': 'Проверка чекинов',
  '/check-in-reports': 'Жалобы на чекины',
  '/shop-reports': 'Ошибки в данных',
  '/roasters': 'Заявки на обжарщиков',
  '/published-shops': 'Кофейни',
  '/coffee-zones': 'Кофейные зоны',
  '/editorial-collections': 'Подборки CoffeePeek',
  '/catalogs': 'Справочники',
  '/shop-tags': 'Теги кофеен',
  '/audit': 'Журнал модерации',
  '/users': 'Пользователи',
  '/app-distribution': 'Релизы приложений',
  '/notifications': 'Уведомления',
  '/logs': 'Логи',
  '/my-shops': 'Мои кофейни',
};

export const AppLayout: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const { pathname } = useLocation();
  const { isDark, toggleTheme } = useTheme();
  const mainRef = React.useRef<HTMLElement>(null);
  const { isAdmin, isModerator } = useUser();
  const compactStaff = isModerator && !isDesktop;
  const moderationBadges = useModerationBadges(isAdmin, isModerator);
  useEffect(() => {
    if (!compactStaff) return;
    document.documentElement.setAttribute('data-admin-compact-staff', '');
    return () => document.documentElement.removeAttribute('data-admin-compact-staff');
  }, [compactStaff]);

  const closeMobileMenu = useCallback(() => {
    setMobileOpen(false);
    window.requestAnimationFrame(() => document.getElementById(compactStaff ? 'admin-telegram-menu' : 'admin-menu-toggle')?.focus());
  }, [compactStaff]);

  useEffect(() => {
    setMobileOpen(false);
    if (compactStaff) mainRef.current?.scrollTo(0, 0);
  }, [pathname, compactStaff]);

  useEffect(() => {
    if (isDesktop) setMobileOpen(false);
  }, [isDesktop]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen && !isDesktop ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isDesktop, mobileOpen]);

  useEffect(() => {
    if (!mobileOpen || isDesktop) return;
    const sidebar = document.getElementById('admin-sidebar');
    sidebar?.querySelector<HTMLElement>('[aria-label="Закрыть меню"]')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMobileMenu();
      }
      if (event.key !== 'Tab' || !sidebar) return;
      const controls = Array.from(sidebar.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter(element => element.getClientRects().length > 0);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || !sidebar.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !sidebar.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [closeMobileMenu, isDesktop, mobileOpen]);

  const title = Object.entries(ROUTE_TITLES).find(([path]) => pathname.startsWith(path))?.[1] ?? 'CoffeePeek Admin';

  const handleMenuClick = () => {
    if (isDesktop) {
      setCollapsed((c) => !c);
    } else {
      if (mobileOpen) closeMobileMenu();
      else setMobileOpen(true);
    }
  };

  // Only the content and sidebar may scroll; focusing a field must not shift the shell.
  return (
    <div className={compactStaff ? "admin-telegram-shell relative flex bg-background-light dark:bg-background-dark overflow-clip" : "relative flex h-[100dvh] bg-background-light dark:bg-background-dark overflow-clip"}>
      {mobileOpen && (
        <button
          type="button"
          aria-label="Закрыть меню"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={closeMobileMenu}
        />
      )}

      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        isDesktop={isDesktop}
        onNavigate={() => { if (!isDesktop) closeMobileMenu(); }}
        onToggle={handleMenuClick}
        moderationBadges={moderationBadges}
      />

      <div className="flex-1 flex flex-col min-h-0 min-w-0 w-full" inert={mobileOpen && !isDesktop}>
        {compactStaff ? (
          <header className="admin-telegram-header flex shrink-0 items-center justify-between gap-3 border-b border-border-light bg-white px-3 dark:border-border-dark dark:bg-surface-dark">
            <h1 className="min-w-0 text-base font-bold leading-tight">{title}</h1>
            <Button type="button" className="size-11 shrink-0" size="icon" variant="ghost" onClick={toggleTheme} aria-label="Переключить тему">
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </Button>
          </header>
        ) : <Header
          title={title}
          onToggleSidebar={handleMenuClick}
          sidebarExpanded={isDesktop ? !collapsed : mobileOpen}
          moderationBadges={moderationBadges}
        />}
        <main ref={mainRef} className={compactStaff ? "admin-telegram-main relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain" : "relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))]"}>
          <ErrorBoundary resetKey={pathname}>
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-24">
                  <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
        {compactStaff && <TelegramMobileNavigation isAdmin={isAdmin} badges={moderationBadges} open={mobileOpen} onToggle={handleMenuClick} />}
      </div>
    </div>
  );
};
