import { useQuery } from '@tanstack/react-query';
import { getCities } from '../../api/coffeeshop';
import { searchShops } from '../../api/discovery';
import { useNearViewport } from '../../hooks/useNearViewport';
import { countCities, numbersLabel } from '../../utils/callPage';

/** Live totals: every city that has coffee shops, and how many. */
export default function CallNumbers() {
  const [root, near] = useNearViewport<HTMLElement>('1500px');
  const { data, isError } = useQuery({
    queryKey: ['callNumbers'], enabled: near, staleTime: 10 * 60_000,
    queryFn: async ({ signal }) => {
      const { data: cities } = await getCities();
      return countCities(await Promise.all(cities.map(async ({ id, name }) =>
        ({ name, shops: (await searchShops({ filters: { city: id }, sort: 'recommended', page: 1, pageSize: 1 }, signal)).totalItems }))));
    },
  });
  if (isError || data && !data.cities.length) return null;

  return <section ref={root} className="call-numbers" aria-labelledby={data && 'numbers-title'} aria-busy={!data}>
    <img src="/images/call/3d/cappuccino.webp" alt="" width={520} height={380} loading="lazy" decoding="async" draggable={false} />
    {data && <>
      <h2 id="numbers-title">{numbersLabel(data.total, data.cities.length)}.</h2>
      <ul>{data.cities.map(({ name, shops }) => <li key={name}>{name} <b>{shops}</b></li>)}</ul>
    </>}
  </section>;
}
