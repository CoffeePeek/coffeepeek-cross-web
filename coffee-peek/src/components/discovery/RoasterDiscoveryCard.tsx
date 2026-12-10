import { Link } from 'react-router-dom';
import type { RoasterCard } from '../../api/discovery';
import { useTheme } from '../../contexts/ThemeContext';
import { getThemeColors } from '../../design-system';
import { Storefront } from '../Icon';

export function RoasterDiscoveryCard({ roaster }: { roaster: RoasterCard }) {
  const { theme } = useTheme();
  const c = getThemeColors(theme);
  const path = roaster.address?.canonicalPath;
  if (!path) return null;

  const photo = roaster.coverPhoto?.urls?.card || roaster.coverPhoto?.fullUrl || roaster.photoUrl;
  const tags = Array.isArray(roaster.tags) ? roaster.tags.filter(tag => tag?.name).slice(0, 3) : [];
  const shopsCount = Number(roaster.coffeeShopsCount);
  const productsCount = Number(roaster.availableCoffeeProducts ?? roaster.coffeeProductsCount);

  return (
    <Link to={path} className="discovery-card group">
      <div
        className="discovery-card-media flex aspect-[16/10] w-full items-center justify-center p-6"
        style={{ background: photo ? '#FFFFFF' : c.surfaceAlt }}
      >
        {photo ? (
          <img src={photo} alt={roaster.name || 'Обжарщик'} loading="lazy" className="max-h-full max-w-full object-contain" />
        ) : (
          <Storefront size={44} color={c.textSecondary} aria-hidden />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-4 sm:p-5">
        <h3 className="break-words text-lg font-extrabold leading-snug tracking-tight group-hover:underline sm:text-xl">
          {roaster.name || 'Обжарщик'}
        </h3>

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold" style={{ color: c.textSecondary }}>
          {Number.isFinite(shopsCount) && shopsCount > 0 && <span>Кофеен: {shopsCount}</span>}
          {Number.isFinite(productsCount) && productsCount > 0 && <span>Позиций кофе: {productsCount}</span>}
        </div>

        {tags.length > 0 && (
          <ul className="mt-auto flex flex-wrap gap-1.5 pt-1" aria-label="Особенности">
            {tags.map((tag, index) => (
              <li
                key={tag.slug || `${tag.name}-${index}`}
                className="max-w-full break-words rounded-full border px-2.5 py-1 text-xs font-medium leading-snug"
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
