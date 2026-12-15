import { ArrowRight, Gift, MapPin, Pencil, Store } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getOwnerShops } from '../api/owner';
import { ownerSectionPath } from '../components/owner/OwnerWorkspace';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { LoadError } from '../components/ui/LoadError';
import { useUser } from '../contexts/UserContext';
import { getErrorMessage } from '../utils/errors';
import { COFFEE_SHOP_STATUS_LABELS, coffeeShopStatusBadgeVariant } from '../constants/coffeeShopStatus';

export function OwnerShopsPage() {
  const { user } = useUser();
  const shops = useQuery({
    queryKey: ['owner', user?.id ?? '', 'shops'],
    queryFn: () => getOwnerShops().then(result => result.data),
    enabled: Boolean(user),
  });

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5">
      <h2 className="font-display text-xl font-bold sm:text-2xl">Мои кофейни</h2>
      {shops.isPending && <p role="status" className="text-sm text-text-muted">Загружаем кофейни…</p>}
      {shops.isError && <LoadError message={getErrorMessage(shops.error, 'Не удалось загрузить кофейни')} retrying={shops.isFetching} onRetry={() => void shops.refetch()} />}
      {shops.data?.length === 0 && <Card className="space-y-2 p-6">
        <Store className="size-6 text-text-muted" aria-hidden="true" />
        <h3 className="font-semibold">Нет привязанных кофеен</h3>
        <p className="text-sm text-text-muted">Обратитесь к администратору, чтобы получить доступ к своей точке.</p>
      </Card>}
      {!!shops.data?.length && <ul className="grid gap-3 md:grid-cols-2">
        {shops.data.map(shop => (
          <li key={shop.id} className="min-w-0">
            <Card className="flex h-full flex-col gap-4 p-4 sm:p-5">
              <Link to={ownerSectionPath(shop.id, 'profile')}
                className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-focus">
                {shop.photos[0] ? <img src={shop.photos[0].fullUrl} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
                  : <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-primary/15"><Store className="size-5" aria-hidden="true" /></span>}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="break-words font-display font-semibold">{shop.name}</h3>
                    <Badge variant={coffeeShopStatusBadgeVariant(shop.status)}>{COFFEE_SHOP_STATUS_LABELS[shop.status]}</Badge>
                  </div>
                  {shop.location?.address && <p className="mt-1 flex items-start gap-1 break-words text-sm text-text-muted"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{shop.location.address}</p>}
                </div>
                <ArrowRight className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
              </Link>
              <div className="mt-auto flex flex-wrap gap-2 border-t border-border-light pt-3 dark:border-border-dark">
                <Button asChild size="sm" className="min-h-11"><Link to={ownerSectionPath(shop.id, 'profile')} aria-label={`Редактировать: ${shop.name}`}><Pencil className="size-4" aria-hidden="true" />Редактировать</Link></Button>
                <Button asChild size="sm" variant="secondary" className="min-h-11"><Link to={ownerSectionPath(shop.id, 'loyalty')} aria-label={`Лояльность: ${shop.name}`}><Gift className="size-4" aria-hidden="true" />Лояльность</Link></Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>}
    </div>
  );
}
