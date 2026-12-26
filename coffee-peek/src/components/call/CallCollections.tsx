import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { Cake, Egg, Factory, Footprints, Laptop, PawPrint, Sparkle, Star, Sun, type Icon } from '@phosphor-icons/react';
import { searchShops } from '../../api/discovery';
import { useNearViewport } from '../../hooks/useNearViewport';
import type { ShopFilters } from '../../utils/catalogSearch';
import { pickCovers, placesLabel } from '../../utils/callPage';
import EndlessRow from '../EndlessRow';

const collections: { title: string; icon: Icon; filters: ShopFilters }[] = [
  { title: 'утром по пути', icon: Footprints, filters: { tags: ['to-go'] } },
  { title: 'с ноутбуком', icon: Laptop, filters: { tags: ['laptop-friendly'] } },
  { title: 'на завтрак', icon: Egg, filters: { tags: ['breakfasts'] } },
  { title: 'посидеть на улице', icon: Sun, filters: { tags: ['outside-seating'] } },
  { title: 'вместе с собакой', icon: PawPrint, filters: { tags: ['pet-friendly'] } },
  { title: 'сами обжаривают', icon: Factory, filters: { tags: ['roastery'] } },
  { title: 'за десертом', icon: Cake, filters: { tags: ['confectionery'] } },
  { title: 'новые места', icon: Sparkle, filters: { isNew: true } },
];

export default function CallCollections() {
  const [root, near] = useNearViewport<HTMLElement>();
  const [selected, setSelected] = useState(0);
  const results = useQueries({ queries: collections.map(({ filters }) => ({
    queryKey: ['callCollection', filters], enabled: near,
    queryFn: ({ signal }: { signal: AbortSignal }) => searchShops({ filters: { city: 'minsk', ...filters }, sort: 'recommended', page: 1, pageSize: 12 }, signal),
  })) });
  const covers = pickCovers(results.map(result => result.data?.items ?? []));
  const cards = collections.map((collection, index) => ({ ...collection, index, cover: covers[index], total: results[index].data?.totalItems }));
  const current = collections[selected];
  const shops = results[selected].data?.items.filter(shop => shop.coverPhoto?.urls?.card).slice(0, 3) ?? [];

  return <section ref={root} className="call-moods" aria-labelledby="moods-title">
    <h2 id="moods-title">какой кофе сегодня?</h2>
    <EndlessRow label="Подборки кофеен Минска" items={cards} itemKey={card => card.title} render={({ title, icon: CardIcon, index, cover, total }, copy) =>
      <button type="button" className="call-collection" aria-pressed={index === selected} tabIndex={copy ? -1 : undefined} onClick={() => setSelected(index)}>
        {cover && <img src={cover} alt="" width={260} height={340} loading="lazy" decoding="async" />}
        <CardIcon size={28} weight="fill" />
        <strong>{title}</strong>
        <span>{total ? placesLabel(total) : 'минск'}</span>
      </button>} />
    <div className="call-places" aria-live="polite">
      <h3><current.icon size={24} weight="fill" aria-hidden="true" />{current.title}.</h3>
      <ul>{shops.map(shop => <li key={shop.address.slug}>
        <Link to={shop.address.canonicalPath}>
          <img src={shop.coverPhoto!.urls!.card} alt="" width={72} height={72} loading="lazy" />
          <span><strong>{shop.name}</strong><span>{shop.addressLine}</span></span>
          {shop.rating > 0 && <b aria-label={`Оценка ${shop.rating.toFixed(1)}`}><Star size={16} weight="fill" aria-hidden="true" />{shop.rating.toFixed(1)}</b>}
        </Link>
      </li>)}</ul>
    </div>
  </section>;
}
