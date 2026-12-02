import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from '@phosphor-icons/react';
import type { CheckInDto } from '../api/coffeeshop';
import { useTheme } from '../contexts/ThemeContext';
import { getThemeClasses } from '../utils/theme';
import { formatCheckInDate } from '../utils/checkInForm';
import { savedDrinkName } from '../utils/consumedDrinks';
import { StarIcon } from './icons';
import CheckInPhotos from './CheckInPhotos';
import ReportCheckInButton from './ReportCheckInButton';
import HomeCheckInCard from './HomeCheckInCard';
import CheckInDrink from './CheckInDrink';
import { captureAnalyticsEvent } from '../lib/analytics';
import type { EngagementAnalyticsEvents } from '../lib/engagementAnalytics';
import { useFeatureExposure } from '../hooks/useFeatureExposure';
import { checkInPath, useOpenCheckIn } from '../hooks/useOpenCheckIn';

export default function CheckInCard({ item, showShop = true, feed = false }: { item: CheckInDto; own?: boolean; showShop?: boolean; feed?: boolean }) {
  if (item.visibility !== 'Public' || item.moderationState !== 'Approved') return null;
  if (item.kind === 'Home') return <HomeCheckInCard item={item} feed={feed} />;
  return <ShopCheckInCard item={item} showShop={showShop} feed={feed} />;
}

function ShopCheckInCard({ item, showShop = true, feed = false }: { item: CheckInDto; showShop?: boolean; feed?: boolean }) {
  const { theme } = useTheme();
  const classes = getThemeClasses(theme);
  const [now, setNow] = useState(() => new Date());
  const average = item.rating ? (item.rating.coffee + item.rating.service + item.rating.place) / 3 : null;
  const published = item.visibility === 'Public' && item.moderationState === 'Approved';
  const username = item.username || 'Пользователь';
  const drinkName = savedDrinkName(item) || (item.drinkSlug ? 'Напиток' : '');
  const exposureRef = useFeatureExposure<HTMLElement>('feed_shop_check_in', 'feed', feed);
  const trackFeedAction = (action: EngagementAnalyticsEvents['feed_item_interacted']['action']) => {
    if (feed) captureAnalyticsEvent('feed_item_interacted', { action, check_in_kind: 'shop' });
  };
  const openPost = useOpenCheckIn(item.id, feed, () => trackFeedAction('open'));
  const date = formatCheckInDate(item, now);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  return <article ref={exposureRef} onClick={openPost} className={`min-w-0 rounded-[20px] border p-4 sm:p-5 ${classes.bg.card} ${classes.border.default} ${classes.text.primary} ${feed ? 'feed-check-in-card cursor-pointer' : ''}`}>
    <header className="mb-4 flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden="true" className={`relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full text-lg font-semibold ${classes.bg.tertiary} ${classes.text.secondary} ${feed ? 'feed-check-in-avatar' : ''}`}>
          {username.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          {item.author ? <Link to={item.author.canonicalPath} onClick={() => trackFeedAction('author')} className={`block truncate font-semibold hover:underline ${feed ? 'text-base sm:text-sm' : 'text-sm'}`}>{username}</Link> : <p className={`truncate font-semibold ${feed ? 'text-base sm:text-sm' : 'text-sm'}`}>{username}</p>}
          <Link to={checkInPath(item.id)} onClick={() => trackFeedAction('open')} className={`mt-0.5 block text-xs hover:underline sm:text-sm ${classes.text.secondary}`}>{date}</Link>
        </div>
      </div>
      {published && <ReportCheckInButton checkInId={item.id} />}
    </header>
    {showShop && (item.shop ? <Link to={item.shop.canonicalPath} state={{ analytics: { source: 'related' } }} onClick={() => trackFeedAction('shop')} className="mb-2 block break-words text-xl font-bold leading-snug hover:underline">{item.shopName || 'Кофейня'}</Link> : <p className="mb-2 break-words text-xl font-bold leading-snug">{item.shopName || 'Кофейня'}</p>)}
    {item.rating && average !== null ? <div className="mb-3 flex items-center gap-2" role="img" aria-label={`Оценка ${average.toFixed(1)} из 5. Кофе ${item.rating.coffee}, сервис ${item.rating.service}, атмосфера ${item.rating.place}`}>
      <div aria-hidden="true" className="flex gap-0.5">
        {Array.from({ length: 5 }, (_, index) => <span key={index} className="relative block h-5 w-5">
          <StarIcon size={20} className={theme === 'light' ? 'text-gray-300' : 'text-stone-500'} />
          <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${Math.max(0, Math.min(1, average - index)) * 100}%` }}><StarIcon filled size={20} className={`max-w-none ${classes.primary.text}`} /></span>
        </span>)}
      </div>
      <span aria-hidden="true" className="text-sm font-medium tabular-nums">{average.toFixed(1)}</span>
    </div> : <p className={`mb-3 text-sm ${classes.text.secondary}`}>Без оценки</p>}
    <p className="whitespace-pre-line break-words text-base leading-[1.55]">{item.text}</p>
    <CheckInPhotos photos={item.photos} shopName={item.shopName} feed={feed} onPhotoOpen={() => trackFeedAction('photo')} />
    {(published || drinkName || item.drinkPhotoUrl) && <div className={`mt-4 flex items-center justify-between gap-4 ${feed ? 'feed-check-in-footer' : ''}`}>
      {published && <div data-card-control className="shrink-0">
      <span aria-label={`Отметок «Нравится»: ${item.helpfulCount}`} className="inline-flex min-h-11 items-center gap-2 text-sm"><Heart aria-hidden="true" size={26} weight={feed && !item.helpfulCount ? 'regular' : 'fill'} className="text-red-500" /><span className="tabular-nums">{item.helpfulCount}</span></span>
      </div>}
      <CheckInDrink name={drinkName} photoUrl={item.drinkPhotoUrl} variants={item.drinkPhotoVariants} onPhotoOpen={() => trackFeedAction('drink_photo')} />
    </div>}
  </article>;
}
