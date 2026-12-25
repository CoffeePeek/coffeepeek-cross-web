import { useState } from 'react';
import { Link } from 'react-router-dom';
import { resolveEditorialCoverUrl, type PublicEditorialSummary } from '../../api/editorialCollections';
import { useTheme } from '../../contexts/ThemeContext';
import { brand, getThemeColors } from '../../design-system';
import { ArrowRight, Compass, MapPin } from '../Icon';

function shopsCountLabel(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} кофейня`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} кофейни`;
  return `${count} кофеен`;
}

export function EditorialCollectionCard({ item, preview = false }: { item: PublicEditorialSummary; preview?: boolean }) {
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const [imageError, setImageError] = useState(false);
  const Title = preview ? 'h4' : 'h3';
  const city = item.cityName || 'Все города';
  const count = shopsCountLabel(item.visibleShopCount);
  const coverUrl = resolveEditorialCoverUrl(item.cover?.url || item.cover?.thumbnailUrl);

  return (
    <Link to={item.canonicalPath} className="discovery-card group">
      <div className="discovery-card-media aspect-[3/2] w-full">
        {coverUrl && !imageError ? (
          <img
            src={coverUrl}
            alt=""
            loading="lazy"
            className="discovery-card-photo object-cover"
            onError={() => setImageError(true)}
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center p-6 text-center"
            style={{
              background: 'linear-gradient(135deg, #2D241F 0%, #1A1412 65%, rgba(234, 179, 8, 0.22) 100%)',
              color: '#FFFFFF',
            }}
          >
            {preview ? (
              <Compass size={48} color={brand.primary} aria-hidden />
            ) : (
              <span aria-hidden className="font-extended text-xl font-black tracking-tight text-white">{item.title}</span>
            )}
          </div>
        )}
        {!preview && (
          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
            <span className="discovery-pill-glass">
              <MapPin size={12} weight="fill" color={brand.primary} aria-hidden />
              {city}
            </span>
            <span className="discovery-pill-glass">{count}</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <Title className="min-w-0 flex-1 [overflow-wrap:anywhere] text-lg font-extrabold leading-snug tracking-tight group-hover:underline sm:text-xl">
            {item.title}
          </Title>
          {!preview && <ArrowRight size={18} color={brand.primary} className="mt-1 shrink-0" aria-hidden />}
        </div>
        {preview && (
          <p className="flex items-center gap-1.5 text-sm font-semibold [overflow-wrap:anywhere]" style={{ color: c.textSecondary }}>
            <MapPin size={16} className="shrink-0" aria-hidden />
            {city} · {count}
          </p>
        )}
        {item.description?.trim() && (
          <p className="discovery-line-clamp-2 text-sm leading-relaxed" style={{ color: c.textSecondary }}>
            {item.description.trim()}
          </p>
        )}
      </div>
    </Link>
  );
}
