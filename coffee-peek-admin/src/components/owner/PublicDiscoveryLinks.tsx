import { ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useUser } from '../../contexts/UserContext';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

export const publicDiscoveryLinks = {
  '/coffee-shops': { label: 'Поиск на CoffeePeek', url: 'https://coffeepeek.by/search' },
  '/map': { label: 'Карта на CoffeePeek', url: 'https://coffeepeek.by/map' },
} as const;

export function OwnerPublicDiscovery({ path, children }: {
  path: keyof typeof publicDiscoveryLinks;
  children: ReactNode;
}) {
  const { isOwner, isAdmin, isModerator } = useUser();
  const [params] = useSearchParams();
  if (!isOwner || isAdmin || isModerator) return children;

  const item = publicDiscoveryLinks[path];
  const url = new URL(item.url);
  const query = path === '/coffee-shops' ? params.get('search')?.trim() : undefined;
  if (query) url.searchParams.set('q', query);

  return (
    <Card className="mx-auto max-w-lg space-y-4 p-5 sm:p-6">
      <h2 className="text-xl font-semibold">{item.label}</h2>
      <p className="text-sm text-text-muted">Откроется публичная версия сайта в новой вкладке.</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild><a href={url.href} target="_blank" rel="noopener noreferrer">
          {item.label}<ExternalLink className="size-4" aria-hidden="true" />
        </a></Button>
        <Button asChild variant="secondary"><Link to="/my-shops">Мои кофейни</Link></Button>
      </div>
    </Card>
  );
}
