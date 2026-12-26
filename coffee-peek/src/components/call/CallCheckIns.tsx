import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Star, UserCircle } from '@phosphor-icons/react';
import { getFeed, type CheckInDto } from '../../api/coffeeshop';
import { checkInPath } from '../../hooks/useOpenCheckIn';
import { useNearViewport } from '../../hooks/useNearViewport';
import { formatCheckInDate } from '../../utils/checkInForm';
import { pickCheckIns, score, shortPhrase } from '../../utils/callPage';
import EndlessRow from '../EndlessRow';
import ProtectedPhoto from '../ProtectedPhoto';

/** How far ahead of the screen photos start loading: about three cards sideways and a phone screen and a half down. */
const AHEAD = 1000;

/**
 * Ids of the check-ins that are on screen or about to be. The row repeats its cards, so a card seen in one
 * copy keeps its photo in all of them, and the loop never comes round to an empty frame.
 */
function useUpcoming(count: number) {
  const list = useRef<HTMLDivElement>(null);
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!list.current || !count) return;
    const near = new Set<Element>();
    // scrollMargin reaches cards clipped by the row itself; browsers without it only look ahead down the page.
    const options: IntersectionObserverInit & { scrollMargin: string } = { rootMargin: `${AHEAD}px`, scrollMargin: `${AHEAD}px` };
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) near.add(target);
        else near.delete(target);
      }
      setIds(new Set([...near].map(card => (card as HTMLElement).dataset.id!)));
    }, options);
    list.current.querySelectorAll('[data-id]').forEach(card => observer.observe(card));
    return () => observer.disconnect();
  }, [count]);
  return [list, ids] as const;
}

function CheckIn({ item, copy, active }: { item: CheckInDto; copy: boolean; active: boolean }) {
  return <Link to={checkInPath(item.id)} data-id={item.id} className="call-checkin" tabIndex={copy ? -1 : undefined}>
    <ProtectedPhoto photo={item.photos[0]} purpose="feed" active={active} className="call-checkin-photo" />
    <span className="call-checkin-text">{shortPhrase(item.text)}</span>
    <span className="call-checkin-place"><MapPin size={16} weight="fill" aria-hidden="true" /><span>{item.shopName}</span>
      <b aria-label={`Оценка ${score(item).toFixed(1)}`}><Star size={16} weight="fill" aria-hidden="true" />{score(item).toFixed(1)}</b></span>
    <span className="call-checkin-author"><UserCircle size={20} weight="fill" aria-hidden="true" /><span>{item.username}</span><time dateTime={item.visitedAt}>{formatCheckInDate(item)}</time></span>
  </Link>;
}

export default function CallCheckIns() {
  const [root, near] = useNearViewport<HTMLElement>('2000px');
  const { data, isError } = useQuery({
    queryKey: ['callCheckIns'], enabled: near, staleTime: 60_000, refetchInterval: 120_000,
    queryFn: () => getFeed({ pageSize: 40 }).then(response => response.data.items.map(item => item.checkIn)),
  });
  const items = pickCheckIns(data ?? []);
  const [list, upcoming] = useUpcoming(items.length);
  if (isError || data && items.length < 4) return null;

  return <section ref={root} className="call-feed" aria-labelledby="feed-title">
    <h2 id="feed-title">Город вкуснее, когда знаешь места</h2>
    <p>Свежие чекины из приложения.</p>
    {data ? <div ref={list}><EndlessRow label="Свежие чекины" items={items} itemKey={item => item.id} speed={36}
      render={(item, copy) => <CheckIn item={item} copy={copy} active={upcoming.has(item.id)} />} /></div>
      : <div className="call-feed-loading" aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <div key={index} className="call-checkin" />)}</div>}
  </section>;
}
