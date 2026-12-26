import { Camera, ClipboardList, Coffee, Menu } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '../../lib/utils';

export function TelegramMobileNavigation({ isAdmin, badges, open, onToggle }: {
  isAdmin: boolean;
  badges: Record<string, number>;
  open: boolean;
  onToggle: () => void;
}) {
  const links = [
    { path: '/telegram', label: 'Заявки', icon: ClipboardList, count: badges['/shop-change-requests'] ?? 0 },
    { path: isAdmin ? '/published-shops' : '/shops', label: 'Кофейни', icon: Coffee, count: isAdmin ? 0 : (badges['/shops'] ?? 0) },
    { path: '/check-ins', label: 'Чекины', icon: Camera, count: badges['/check-ins'] ?? 0 },
  ];
  const item = 'relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold focus-visible:outline-2 focus-visible:outline-focus';
  return (
    <nav aria-label="Быстрые разделы" className="admin-telegram-tabs grid shrink-0 grid-cols-4 gap-1 border-t border-border-light bg-white px-2 pt-1.5 dark:border-border-dark dark:bg-surface-dark">
      {links.map(({ path, label, icon: Icon, count }) => (
        <NavLink key={path} to={path} aria-label={count > 0 ? `${label}: ${count} на проверке` : undefined}
          className={({ isActive }) => cn(item, isActive ? 'bg-primary/20 text-text-main dark:text-white' : 'text-text-muted')}>
          <span className="relative">
            <Icon className="size-5" aria-hidden="true" />
            {count > 0 && <span aria-hidden="true" className="absolute -right-3 -top-1 size-2 rounded-full bg-red-500" />}
          </span>
          <span>{label}</span>
        </NavLink>
      ))}
      <button id="admin-telegram-menu" type="button" className={cn(item, 'text-text-muted')} aria-controls="admin-sidebar" aria-expanded={open} onClick={onToggle}>
        <Menu className="size-5" aria-hidden="true" /> Ещё
      </button>
    </nav>
  );
}
