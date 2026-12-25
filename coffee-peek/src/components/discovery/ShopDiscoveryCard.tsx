import { Link } from 'react-router-dom';
import { getPhotoUrl } from '../../api/coffeeshop';
import type { ShopCard } from '../../api/discovery';
import { getCoffeeWaveLabel, getCoffeeWaveRoman } from '../../utils/coffeeWave';
import { useTheme } from '../../contexts/ThemeContext';
import { brand, getThemeColors } from '../../design-system';
import { CaretRight, MapPin, Star } from '../Icon';
import ShopPhotoPlaceholder from '../ShopPhotoPlaceholder';

export function ShopDiscoveryCard({ shop }: { shop: ShopCard }) {
  const { theme } = useTheme();
  const dark = theme === 'dark';
  const c = getThemeColors(theme);
  const path = shop.address?.canonicalPath;
  if (!path) return null;

  const photo = shop.coverPhoto ? getPhotoUrl(shop.coverPhoto, 'card') : '';
  const waveLabel = getCoffeeWaveLabel(shop.coffeeWave);
  const waveRoman = getCoffeeWaveRoman(shop.coffeeWave);
  const hasRating = Number.isFinite(shop.rating) && shop.rating >= 1 && shop.rating <= 5 && shop.checkInCount > 0;
  const tagNames = Array.isArray(shop.tags)
    ? shop.tags.map(tag => tag?.name?.trim()).filter((name): name is string => Boolean(name)).slice(0, 4)
    : [];
  const metaLine = tagNames.length > 0 ? tagNames.join(' · ') : 'Кофейня';
  const priceSample = Array.isArray(shop.matchingMenuItems)
    ? shop.matchingMenuItems.find(item => typeof item.price === 'number' && Number.isFinite(item.price))
    : undefined;

  return (
    <Link to={path} className="discovery-card group">
      <div className="discovery-card-media aspect-[16/10] w-full">
        {photo ? (
          <img src={photo} alt={shop.name} loading="lazy" className="discovery-card-photo object-cover" />
        ) : (
          <ShopPhotoPlaceholder />
        )}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          <div>
            {waveRoman && (
              <span
                className="discovery-pill-glass min-w-8 justify-center rounded-xl px-2.5"
                title={waveLabel ?? undefined}
                aria-label={waveLabel ?? undefined}
              >
                {waveRoman}
              </span>
            )}
          </div>
          {hasRating && (
            <span
              className="discovery-pill-glass rounded-xl px-2.5"
              aria-label={`Рейтинг ${shop.rating.toFixed(1)} из 5, чекинов: ${shop.checkInCount}`}
            >
              <Star size={14} weight="fill" color={brand.primary} aria-hidden />
              <span>{shop.rating.toFixed(1)}</span>
              <span className="font-medium opacity-75">({shop.checkInCount})</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2.5">
          <h3 className="min-w-0 flex-1 truncate text-lg font-extrabold leading-snug tracking-tight group-hover:underline sm:text-xl">
            {shop.name}
          </h3>
          {shop.isOpen === true && (
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${
                dark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-500/15 text-emerald-700'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
              Открыто
            </span>
          )}
          {shop.isOpen === false && (
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${
                dark ? 'bg-white/10 text-stone-400' : 'bg-stone-200/80 text-stone-600'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-stone-400" aria-hidden />
              Закрыто
            </span>
          )}
        </div>

        <p className="flex items-start gap-1.5 text-sm leading-snug" style={{ color: c.textSecondary }}>
          <MapPin size={16} weight="fill" color={brand.goldWarm} className="mt-0.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">{shop.addressLine || 'Адрес уточняется'}</span>
        </p>

        {priceSample && (
          <p className="text-xs font-semibold" style={{ color: brand.goldWarm }}>
            {priceSample.name}: {priceSample.price} {priceSample.currency || 'BYN'}
          </p>
        )}

        <div
          className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs font-medium"
          style={{ color: c.textSecondary }}
        >
          <span className="min-w-0 truncate">{metaLine}</span>
          <CaretRight
            size={16}
            className="shrink-0 opacity-65 transition-transform duration-150 group-hover:translate-x-0.5"
            aria-hidden
          />
        </div>
      </div>
    </Link>
  );
}
