import { ArrowLeft, ChevronRight, Clock3, Coffee, Utensils, Gift, Image, MapPin, Store } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { PublishedShop } from '../../api/admin';
import { COFFEE_SHOP_STATUS_LABELS, coffeeShopStatusBadgeVariant } from '../../constants/coffeeShopStatus';
import { Badge } from '../ui/Badge';

const sections = [
  { id: 'profile', title: 'Карточка', icon: Store },
  { id: 'hours', title: 'График', icon: Clock3 },
  { id: 'photos', title: 'Фото', icon: Image },
  { id: 'coffee', title: 'Кофе', icon: Coffee },
  { id: 'menu', title: 'Меню', icon: Utensils },
  { id: 'loyalty', title: 'Лояльность', icon: Gift },
] as const;

export type OwnerSection = typeof sections[number]['id'] | 'shelf';

export function ownerSectionPath(shopId: string, section: OwnerSection): string {
  const root = `/my-shops/${encodeURIComponent(shopId)}`;
  if (section === 'profile') return root;
  if (section === 'loyalty') return `${root}/loyalty`;
  return `${root}?section=${section}`;
}

export function ownerSectionFromUrl(subroute: string | undefined, query: string | null): OwnerSection | undefined {
  if (subroute === 'loyalty') return 'loyalty';
  if (subroute) return undefined;
  return query === 'hours' || query === 'photos' || query === 'coffee' || query === 'shelf' || query === 'menu' ? query : 'profile';
}

export function OwnerWorkspace({ shop, active, drafts, guardBack, children }: {
  shop: PublishedShop;
  active: OwnerSection;
  drafts: ReadonlySet<OwnerSection>;
  guardBack: (event: MouseEvent<HTMLAnchorElement>) => void;
  children: ReactNode;
}) {
  const address = shop.location?.address;
  const cover = shop.photos[0];
  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-4 sm:space-y-6">
      <Link to="/my-shops" onClick={guardBack}
        className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-text-muted hover:text-text-main focus-visible:outline-2 focus-visible:outline-focus dark:hover:text-white">
        <ArrowLeft className="size-4" aria-hidden="true" /> Мои кофейни
      </Link>
      <header className="flex min-w-0 items-center gap-3 rounded-2xl border border-border-light bg-white p-4 dark:border-border-dark dark:bg-surface-dark sm:gap-4 sm:p-5">
        {cover ? <img src={cover.fullUrl} alt="" className="size-14 shrink-0 rounded-xl object-cover sm:size-16" />
          : <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-primary/15 text-text-main dark:text-white sm:size-16"><Store className="size-6" aria-hidden="true" /></span>}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="break-words font-display text-xl font-bold sm:text-2xl">{shop.name}</h2>
            <Badge variant={coffeeShopStatusBadgeVariant(shop.status)}>{COFFEE_SHOP_STATUS_LABELS[shop.status]}</Badge>
          </div>
          {address && <p className="mt-1 flex items-start gap-1.5 break-words text-sm text-text-muted"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{address}</p>}
        </div>
      </header>
      <div className="grid min-w-0 gap-4 xl:grid-cols-[13rem_minmax(0,1fr)] xl:items-start xl:gap-6">
        <nav aria-label="Разделы кофейни"
          className="grid grid-cols-2 gap-1 rounded-xl border border-border-light bg-white p-2 dark:border-border-dark dark:bg-surface-dark sm:grid-cols-3 xl:sticky xl:top-2 xl:grid-cols-1">
          {sections.map(({ id, title, icon: Icon }) => (
            <Link key={id} to={ownerSectionPath(shop.id, id)} aria-current={(active === id || (id === 'coffee' && active === 'shelf')) ? 'page' : undefined}
              className={`flex min-h-11 min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-focus
                ${(active === id || (id === 'coffee' && active === 'shelf')) ? 'bg-primary/20 text-text-main ring-1 ring-inset ring-primary/60 dark:text-white' : 'text-text-muted hover:bg-stone-100 hover:text-text-main dark:hover:bg-white/10 dark:hover:text-white'}`}>
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">{title}</span>
              {(drafts.has(id) || (id === 'coffee' && drafts.has('shelf'))) && <span className="size-2 shrink-0 rounded-full bg-primary" role="img" aria-label="Не сохранено" />}
              <ChevronRight className="hidden size-4 shrink-0 opacity-40 xl:block" aria-hidden="true" />
            </Link>
          ))}
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
