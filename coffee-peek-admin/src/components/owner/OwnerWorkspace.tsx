import { ArrowLeft, Clock3, Coffee, Utensils, Gift, Image, MapPin, QrCode, Store } from 'lucide-react';
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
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
  { id: 'qr', title: 'QR', icon: QrCode },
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
  return query === 'hours' || query === 'photos' || query === 'coffee' || query === 'shelf' || query === 'menu' || query === 'qr' ? query : 'profile';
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
  const navigation = useRef<HTMLElement>(null);

  useEffect(() => {
    const strip = navigation.current;
    const current = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !current) return;
    const bounds = strip.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.left < bounds.left) strip.scrollBy({ left: item.left - bounds.left - 4 });
    else if (item.right > bounds.right) strip.scrollBy({ left: item.right - bounds.right + 4 });
  }, [active]);

  return (
    <div className="w-full max-w-6xl min-w-0 space-y-2">
      <header className="flex min-w-0 items-center gap-2 rounded-xl border border-border-light bg-white px-2 py-1.5 dark:border-border-dark dark:bg-surface-dark sm:gap-3 sm:px-3">
        <Link to="/my-shops" onClick={guardBack}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-text-muted hover:text-text-main focus-visible:outline-2 focus-visible:outline-focus dark:hover:text-white">
          <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
          <span className="sr-only whitespace-nowrap sm:not-sr-only">Мои кофейни</span>
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-2 border-l border-border-light pl-2 dark:border-border-dark sm:gap-2.5 sm:pl-3">
          {cover ? <img src={cover.fullUrl} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
            : <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/15 text-text-main dark:text-white"><Store className="size-5" aria-hidden="true" /></span>}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="min-w-0 truncate font-display text-lg font-bold leading-tight" title={shop.name}>{shop.name}</h2>
              <Badge className="shrink-0 whitespace-nowrap" variant={coffeeShopStatusBadgeVariant(shop.status)}>
                {COFFEE_SHOP_STATUS_LABELS[shop.status]}
              </Badge>
            </div>
            {address && <p className="flex min-w-0 items-center gap-1 text-sm leading-tight text-text-muted dark:text-stone-300" title={address}>
              <MapPin className="size-3 shrink-0" aria-hidden="true" /><span className="min-w-0 truncate">{address}</span>
            </p>}
          </div>
        </div>
      </header>
      <nav ref={navigation} aria-label="Разделы кофейни"
        className="flex min-w-0 flex-nowrap gap-1 overflow-x-auto overscroll-x-contain border-b border-border-light pb-1 dark:border-border-dark [scrollbar-width:thin]">
        {sections.map(({ id, title, icon: Icon }) => {
          const selected = active === id || (id === 'coffee' && active === 'shelf');
          const dirty = drafts.has(id) || (id === 'coffee' && drafts.has('shelf'));
          return (
            <Link key={id} to={ownerSectionPath(shop.id, id)} aria-current={selected ? 'page' : undefined}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus lg:min-w-max lg:flex-1
                ${selected ? 'bg-primary/20 text-text-main ring-1 ring-inset ring-primary/60 dark:text-white' : 'text-text-muted hover:bg-stone-100 hover:text-text-main dark:hover:bg-white/10 dark:hover:text-white'}`}>
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{title}</span>
              {dirty && <span className="ml-auto size-2 shrink-0 rounded-full bg-primary" role="img" aria-label="Не сохранено" />}
            </Link>
          );
        })}
      </nav>
      <div className="w-full min-w-0">{children}</div>
    </div>
  );
}
