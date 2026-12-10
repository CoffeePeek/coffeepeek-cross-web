import { Link } from 'react-router-dom';
import { getPhotoUrl } from '../../api/coffeeshop';
import type { ShopCard } from '../../api/discovery';
import { getCoffeeWaveLabel } from '../../utils/coffeeWave';
import { useTheme } from '../../contexts/ThemeContext';
import { brand, getThemeColors } from '../../design-system';
import { MapPin, Star } from '../Icon';
import ShopPhotoPlaceholder from '../ShopPhotoPlaceholder';

export function ShopDiscoveryCard({ shop }: { shop: ShopCard }) {
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const path = shop.address?.canonicalPath;
  if (!path) return null;

  const photo = shop.coverPhoto ? getPhotoUrl(shop.coverPhoto, 'card') : '';
  const waveLabel = getCoffeeWaveLabel(shop.coffeeWave);
  const hasRating = Number.isFinite(shop.rating) && shop.rating >= 1 && shop.rating <= 5 && shop.checkInCount > 0;
  const tags = Array.isArray(shop.tags) ? shop.tags.filter(tag => tag?.name).slice(0, 3) : [];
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
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {waveLabel && <span className="discovery-pill-glass">{waveLabel}</span>}
            {shop.isOpen === true && (
              <span className="discovery-pill-glass">
                <span className="h-2 w-2 rounded-full bg-[#22C55E]" aria-hidden />
                Открыто
              </span>
            )}
            {shop.isOpen === false && (
              <span className="discovery-pill-glass opacity-80">
                <span className="h-2 w-2 rounded-full bg-stone-400" aria-hidden />
                Закрыто
              </span>
            )}
          </div>
          {hasRating && (
            <span className="discovery-pill-glass" aria-label={`Рейтинг ${shop.rating.toFixed(1)} из 5`}>
              <Star size={13} weight="fill" color={brand.primary} aria-hidden />
              {shop.rating.toFixed(1)}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 flex-1 break-words text-lg font-extrabold leading-snug tracking-tight group-hover:underline sm:text-xl">
            {shop.name}
          </h3>
          {shop.checkInCount > 0 && (
            <span className="shrink-0 pt-0.5 text-xs font-semibold" style={{ color: c.textSecondary }}>
              {shop.checkInCount} чек.
            </span>
          )}
        </div>

        <p className="flex items-start gap-1.5 text-sm leading-snug" style={{ color: c.textSecondary }}>
          <MapPin size={16} weight="fill" color={brand.goldWarm} className="mt-0.5 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{shop.addressLine || 'Адрес уточняется'}</span>
        </p>

        {priceSample && (
          <p className="text-xs font-semibold" style={{ color: brand.goldWarm }}>
            {priceSample.name}: {priceSample.price} {priceSample.currency || 'BYN'}
          </p>
        )}

        {tags.length > 0 && (
          <ul className="mt-auto flex flex-wrap gap-1.5 pt-1" aria-label="Особенности">
            {tags.map(tag => (
              <li
                key={tag.slug}
                className="rounded-full border px-2.5 py-1 text-xs font-medium"
                style={{ borderColor: c.border, color: c.textSecondary }}
              >
                {tag.name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Link>
  );
}
