import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getCities } from '../../api/coffeeshop';
import { searchShops } from '../../api/discovery';
import { useNearViewport } from '../../hooks/useNearViewport';
import cityCatalog from '../../seo/cityCatalog.json';
import { countCities, numbersLabel } from '../../utils/callPage';

const slugs = new Map(cityCatalog.map(({ name, slug }) => [name, slug]));

/** Every city that has coffee shops, with live totals. The links do not wait for the totals: search engines follow them. */
export default function CallNumbers() {
  const [root, near] = useNearViewport<HTMLElement>('1500px');
  const { data } = useQuery({
    queryKey: ['callNumbers'], enabled: near, staleTime: 10 * 60_000,
    queryFn: async ({ signal }) => {
      const { data: cities } = await getCities();
      return countCities(await Promise.all(cities.map(async ({ id, name }) =>
        ({ name, shops: (await searchShops({ filters: { city: id }, sort: 'recommended', page: 1, pageSize: 1 }, signal)).totalItems }))));
    },
  });
  const cities: { name: string; shops?: number }[] = data?.cities.length ? data.cities : cityCatalog;

  return <section ref={root} className="call-numbers" aria-labelledby="numbers-title">
    <img src="/images/call/3d/cappuccino.webp" alt="" width={520} height={380} loading="lazy" decoding="async" draggable={false} />
    <h2 id="numbers-title">{data?.cities.length ? `${numbersLabel(data.total, data.cities.length)}.` : 'кофейни в твоём городе.'}</h2>
    <ul>
      {cities.map(({ name, shops }) => {
        const label = <>{name}{shops !== undefined && <> <b>{shops}</b></>}</>;
        const slug = slugs.get(name);
        return <li key={name}>{slug ? <Link to={`/cities/${slug}`}>{label}</Link> : label}</li>;
      })}
      <li><Link to="/cities/minsk/specialty">спешелти в минске</Link></li>
    </ul>
  </section>;
}
