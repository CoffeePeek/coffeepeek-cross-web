import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { RoasterCard } from '../../api/discovery';
import { getPhotoUrl, getRoasterBySlug } from '../../api/coffeeshop';
import { useTheme } from '../../contexts/ThemeContext';
import { getThemeColors } from '../../design-system';
import { Coffee, CoffeeBean, Factory } from '../Icon';
import Shimmer from '../skeletons/Shimmer';

export function RoasterDiscoveryCard({ roaster }: { roaster: RoasterCard }) {
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const path = roaster.address?.canonicalPath;
  const slug = roaster.address?.slug;
  const cardRef = useRef<HTMLAnchorElement>(null);
  const [visible, setVisible] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);

  useEffect(() => {
    if (!slug || !path || visible || !cardRef.current) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '200px' });
    observer.observe(cardRef.current);
    return () => observer.disconnect();
  }, [slug, path, visible]);

  const { data: details } = useQuery({
    queryKey: ['roaster', 'detail', slug],
    queryFn: async ({ signal }) => (await getRoasterBySlug(slug!, signal)).data,
    enabled: visible && !!slug && !!path,
    staleTime: 5 * 60_000,
    retry: false,
  });
  if (!path) return null;

  const name = roaster.name?.trim() || slug || 'Обжарщик';
  const photo = roaster.coverPhoto?.urls?.card?.trim() || roaster.photoUrl?.trim()
    || roaster.coverPhoto?.fullUrl?.trim() || (details?.photos?.[0] && getPhotoUrl(details.photos[0], 'card'));
  const about = details?.about?.trim();
  const countLabel = (value: number | string | null) => {
    const count = Number(value);
    return Number.isInteger(count) && count > 0 ? count.toLocaleString('ru-RU') : '—';
  };
  const shopsCount = countLabel(roaster.coffeeShopsCount);
  const productsCount = countLabel(roaster.coffeeProductsCount);
  const showPhoto = photo && photo !== failedPhoto;

  return (
    <Link ref={cardRef} to={path} className="discovery-card roaster-discovery-card group">
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl"
          style={{ background: showPhoto ? '#FFFFFF' : c.surfaceAlt }}>
          {showPhoto ? <img src={photo} alt="" loading="lazy" className="h-full w-full object-contain" onError={() => setFailedPhoto(photo)} />
            : <Factory size={28} color={c.textSecondary} aria-hidden />}
        </div>
        <div className="min-w-0 flex-1">
          <h3 title={name} className="truncate text-base font-bold leading-6 group-hover:underline">{name}</h3>
          {about && <p className="mt-0.5 line-clamp-3 text-sm leading-5" style={{ color: c.textSecondary }}>{about}</p>}
        </div>
      </div>
      <div className="mt-auto grid grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] items-center gap-2">
        <span className="flex min-w-0 items-center gap-1.5" aria-label={`Кофейни: ${shopsCount}`}>
          <Coffee size={20} color={c.textSecondary} className="shrink-0" aria-hidden />
          <span className="text-sm font-bold tabular-nums">{shopsCount}</span>
          <span className="truncate text-xs lowercase" style={{ color: c.textSecondary }}>Кофейни</span>
        </span>
        <span aria-hidden className="h-5" style={{ background: c.border }} />
        <span className="flex min-w-0 items-center gap-1.5" aria-label={`Каталог: ${productsCount}`}>
          <CoffeeBean size={20} color={c.textSecondary} className="shrink-0" aria-hidden />
          <span className="text-sm font-bold tabular-nums">{productsCount}</span>
          <span className="truncate text-xs lowercase" style={{ color: c.textSecondary }}>Каталог</span>
        </span>
      </div>
    </Link>
  );
}

export function RoasterDiscoveryCardSkeleton({ count = 6 }: { count?: number }) {
  return <>{Array.from({ length: count }, (_, index) => <div key={index} className="discovery-card roaster-discovery-card" aria-hidden>
    <div className="flex items-start gap-3">
      <Shimmer width={64} height={64} style={{ borderRadius: 12, flexShrink: 0 }} />
      <div className="min-w-0 flex-1 space-y-2"><Shimmer width="70%" height={24} /><Shimmer height={14} /><Shimmer width="85%" height={14} /></div>
    </div>
    <div className="mt-auto grid grid-cols-2 gap-4"><Shimmer height={20} /><Shimmer height={20} /></div>
  </div>)}</>;
}
