import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from '@phosphor-icons/react';
import { getBrewMethods, type CheckInDto } from '../api/coffeeshop';
import type { HomeCheckIn } from '../api/homeCheckIns';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '../contexts/ThemeContext';
import { getThemeColors } from '../constants/colors';
import { getThemeClasses } from '../utils/theme';
import { formatCheckInDate } from '../utils/checkInForm';
import { savedDrinkName } from '../utils/consumedDrinks';
import { brewMethodName } from '../utils/brewMethodName';
import CheckInPhotos from './CheckInPhotos';
import ReportCheckInButton from './ReportCheckInButton';
import CheckInDrink from './CheckInDrink';
import { captureAnalyticsEvent } from '../lib/analytics';
import { useFeatureExposure } from '../hooks/useFeatureExposure';
import { checkInPath, useOpenCheckIn } from '../hooks/useOpenCheckIn';

const recipe = (item: CheckInDto | HomeCheckIn) => item.home || item;
const durationLabel = (seconds?: number | null) => seconds ? `${seconds} с` : '';

type HomeCheckInCardProps = { item: CheckInDto | HomeCheckIn; own?: boolean; feed?: boolean; detailOnly?: boolean; onDetailClose?: () => void };

export default function HomeCheckInCard(props: HomeCheckInCardProps) {
  if (props.item.visibility !== 'Public' || props.item.moderationState !== 'Approved') return null;
  return <PublicHomeCheckInCard {...props} />;
}

function PublicHomeCheckInCard({ item, feed = false, detailOnly = false, onDetailClose }: HomeCheckInCardProps) {
  const { theme } = useTheme();
  const colors = getThemeColors(theme);
  const classes = getThemeClasses(theme);
  const [detailOpen, setDetailOpen] = useState(detailOnly);
  const methods = useQuery({ queryKey: ['brewMethods'], queryFn: () => getBrewMethods().then(response => response.data) });
  const shown = item;
  const home = recipe(shown);
  const drink = savedDrinkName(shown) || (shown.drinkSlug || shown.drinkPhotoUrl ? 'Напиток' : '');
  const name = item.username || 'Пользователь';
  const published = item.visibility === 'Public' && item.moderationState === 'Approved';
  const exposureRef = useFeatureExposure<HTMLElement>('feed_home_check_in', 'feed', feed && !detailOnly);
  const open = () => {
    if (feed) captureAnalyticsEvent('feed_item_interacted', { action: 'home_detail', check_in_kind: 'home' });
    setDetailOpen(true);
  };
  const closeDetail = () => { setDetailOpen(false); onDetailClose?.(); };
  const trackOpen = () => captureAnalyticsEvent('feed_item_interacted', { action: 'open', check_in_kind: 'home' });
  const openPost = useOpenCheckIn(item.id, feed && !detailOnly, trackOpen);
  const date = formatCheckInDate({ createdAtUtc: item.createdAtUtc || item.preparedAtUtc || '', visitedAt: item.preparedAtUtc || item.preparedAt }, new Date());
  const cardStyle = { background: colors.card, borderColor: theme === 'light' ? '#E5E7EB' : colors.border, color: colors.textPrimary };
  return <>
    {!detailOnly && <article ref={exposureRef} onClick={openPost} className={`min-w-0 rounded-[20px] border p-4 sm:p-5 ${classes.bg.card} ${classes.border.default} ${classes.text.primary} ${feed ? 'feed-check-in-card cursor-pointer' : ''}`}>
      <header className="mb-4 flex items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-3"><span aria-hidden="true" className={`relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full text-lg font-semibold ${classes.bg.tertiary} ${classes.text.secondary} ${feed ? 'feed-check-in-avatar' : ''}`}>{name.charAt(0).toUpperCase()}</span><div className="min-w-0">{item.author ? <Link to={item.author.canonicalPath} className={`block truncate font-semibold hover:underline ${feed ? 'text-base sm:text-sm' : 'text-sm'}`}>{name}</Link> : <p className={`truncate font-semibold ${feed ? 'text-base sm:text-sm' : 'text-sm'}`}>{name}</p>}<Link to={checkInPath(item.id)} onClick={trackOpen} className={`mt-0.5 block text-xs hover:underline sm:text-sm ${classes.text.secondary}`}>{date}</Link></div></div>{published && <ReportCheckInButton checkInId={item.id} />}</header>
      <button type="button" onClick={open} className="mb-2 block min-h-11 w-full break-words border-0 p-0 text-left text-xl font-bold leading-snug">Кофе дома</button>
      {home.beanName && <p className="font-semibold">{home.beanName}</p>}
      <p className="text-sm" style={{ color: colors.textSecondary }}>{[brewMethodName(home.brewMethodCode, methods.data), home.doseGrams != null ? `${home.doseGrams} г` : '', durationLabel(home.brewDurationSeconds), home.tasteScore ? `★ ${home.tasteScore}/5` : ''].filter(Boolean).join(' · ')}</p>
      {shown.text && <p className="mt-3 whitespace-pre-line break-words text-base leading-[1.55]">{shown.text}</p>}
      <CheckInPhotos photos={shown.photos || []} shopName="Кофе дома" feed={feed} onPhotoOpen={() => { if (feed) captureAnalyticsEvent('feed_item_interacted', { action: 'photo', check_in_kind: 'home' }); }} />
      {(published || drink) && <div className={`mt-4 flex items-center justify-between gap-4 ${feed ? 'feed-check-in-footer' : ''}`}>
        {published && <div data-card-control className="shrink-0"><span aria-label={`Отметок «Нравится»: ${item.helpfulCount || 0}`} className="inline-flex min-h-11 items-center gap-2 text-sm"><Heart aria-hidden="true" size={26} weight={feed && !item.helpfulCount ? 'regular' : 'fill'} className="text-red-500" /><span className="tabular-nums">{item.helpfulCount || 0}</span></span></div>}
        {drink && <CheckInDrink name={drink} photoUrl={shown.drinkPhotoUrl} variants={shown.drinkPhotoVariants} onPhotoOpen={() => { if (feed) captureAnalyticsEvent('feed_item_interacted', { action: 'drink_photo', check_in_kind: 'home' }); }} />}
      </div>}
    </article>}
    {detailOpen && <div role="presentation" className="fixed inset-0 z-[1360] flex items-end justify-center bg-black/55 sm:items-center" onMouseDown={event => { if (event.target === event.currentTarget) closeDetail(); }}>
      <section role="dialog" aria-modal="true" aria-label="Домашний чекин" className="max-h-[90dvh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] border p-5 sm:rounded-[28px]" style={cardStyle}>
        <div className="flex justify-between"><h2 className="text-2xl font-bold">Кофе дома</h2><button type="button" aria-label="Закрыть" onClick={closeDetail} className="h-11 w-11 text-2xl">×</button></div>
        <p className="mt-2 text-sm">{shown.preparedOn || shown.home?.preparedOn}</p>
        <p className="mt-2">{[home.beanName, brewMethodName(home.brewMethodCode, methods.data), home.doseGrams != null ? `${home.doseGrams} г` : '', durationLabel(home.brewDurationSeconds)].filter(Boolean).join(' · ')}</p>
        <p className="mt-2">Оценка: {home.tasteScore || '—'}/5</p>
        {shown.text && <p className="mt-3 whitespace-pre-line">{shown.text}</p>}
        <CheckInPhotos photos={shown.photos || []} shopName="Кофе дома" />
        {drink && <div className="mt-3 flex justify-end"><CheckInDrink name={drink} photoUrl={shown.drinkPhotoUrl} variants={shown.drinkPhotoVariants} /></div>}
      </section>
    </div>}
  </>;
}
