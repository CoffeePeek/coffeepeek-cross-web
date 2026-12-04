import React, { useMemo, useState } from 'react';
import { formatMenuPrice, type ShopMenuDto, type ShopMenuItemDto } from '../../api/menu';
import { getPhotoUrl } from '../../api/coffeeshop';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { useFeatureExposure } from '../../hooks/useFeatureExposure';
import { formatShopMenuDate, formatShopMenuVolume, getPresentMenuGroups, getShopMenuItemName } from '../../utils/shopMenuPresentation';
import PhotoLightbox from '../PhotoLightbox';
import { AppIcon } from '../icons';

interface ShopMenuSectionProps {
  menu: ShopMenuDto | null | undefined;
  textMain: string;
  textMuted: string;
  cardBg: string;
  borderColor: string;
}

const DrinkGroup: React.FC<{ title: string; items: ShopMenuItemDto[]; currency: string }> = ({ title, items, currency }) => (
  <div className="min-w-0">
    <h3 className="mb-1 text-xs font-semibold" style={{ color: 'var(--shop-muted)' }}>{title}</h3>
    <ul className="space-y-1">
      {items.map((item, index) => <li key={`${item.slug}-${index}`} className="flex min-h-9 items-start justify-between gap-3 py-1 text-[15px] leading-5">
        <span className="min-w-0 break-words">
          {getShopMenuItemName(item)}
          {formatShopMenuVolume(item.volumeMl) && <span className="mt-0.5 block text-xs" style={{ color: 'var(--shop-muted)' }}>{formatShopMenuVolume(item.volumeMl)}</span>}
        </span>
        <span className="shrink-0 text-right font-semibold tabular-nums">
          {item.price != null && Number.isFinite(item.price) ? formatMenuPrice(item.price, item.currency?.trim() || currency || 'BYN') : '—'}
        </span>
      </li>)}
    </ul>
  </div>
);

export const ShopMenuSection: React.FC<ShopMenuSectionProps> = ({ menu }) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const grouped = useMemo(() => getPresentMenuGroups(menu?.items ?? []), [menu?.items]);
  const photos = useMemo(() => (menu?.photos ?? [])
    .map(photo => ({ ...photo, fullUrl: photo.fullUrl || photo.urls?.detail || photo.urls?.fullscreen || null }))
    .filter(photo => photo.fullUrl)
    .sort((left, right) => (left.sortIndex ?? Number.MAX_SAFE_INTEGER) - (right.sortIndex ?? Number.MAX_SAFE_INTEGER)), [menu?.photos]);
  const hasContent = grouped.length > 0 || photos.length > 0;
  const exposureRef = useFeatureExposure<HTMLElement>('shop_menu', 'shop_detail', hasContent);
  if (!menu || !hasContent) return null;

  const captured = formatShopMenuDate(menu.capturedAtUtc);
  const updated = menu.updatedAtUtc !== menu.capturedAtUtc ? formatShopMenuDate(menu.updatedAtUtc) : null;
  const currentIndex = Math.min(previewIndex, Math.max(photos.length - 1, 0));
  const openPhoto = () => {
    captureAnalyticsEvent('shop_content_interacted', { section: 'menu', action: 'open' });
    setLightboxIndex(currentIndex);
  };

  return <section ref={exposureRef} className="min-w-0" aria-label="Меню кофейни">
    <h2 className="shop-section-heading">Меню</h2>
    <div className="shop-detail-card min-w-0 p-4 sm:p-5">
      <div className="flex flex-wrap items-start gap-5">
        {grouped.length > 0 && <div className="min-w-[128px] flex-[1_1_128px] space-y-3" style={{ color: 'var(--shop-text)' }}>
          {grouped.map((group, index) => <div key={group.key} className={index ? 'border-t pt-3' : ''} style={{ borderColor: 'var(--shop-border)' }}>
            <DrinkGroup title={group.title} items={group.items} currency={menu.currency} />
          </div>)}
        </div>}
        {photos.length > 0 && <div className="mx-auto w-[148px] shrink-0 space-y-2">
          <div className="relative h-[248px] pr-6">
            {photos.length > 2 && <span aria-hidden className="absolute inset-y-3 right-0 w-[124px] rounded-xl border" style={{ background: 'var(--shop-inset)', borderColor: 'var(--shop-border)' }} />}
            {photos.length > 1 && <span aria-hidden className="absolute inset-y-1.5 right-3 w-[124px] rounded-xl border" style={{ background: 'var(--shop-inset)', borderColor: 'var(--shop-border)' }} />}
            <button type="button" onClick={openPhoto} aria-label={`Открыть фото меню ${currentIndex + 1} из ${photos.length}`}
              className="relative block h-full w-[124px] overflow-hidden rounded-xl border-0 p-0 text-left shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--shop-accent)]"
              style={{ background: 'var(--shop-inset)' }}>
              <img src={getPhotoUrl(photos[currentIndex], 'detail')} alt={`Меню — фото ${currentIndex + 1}`} className="h-full w-full object-cover" loading="lazy" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-3 pt-10 text-center text-xs font-medium text-white">Открыть меню</span>
            </button>
          </div>
          <div className="flex min-h-11 items-center justify-between gap-1" style={{ color: 'var(--shop-muted)' }}>
            {photos.length > 1 && <button type="button" aria-label="Предыдущее фото меню" onClick={() => setPreviewIndex((currentIndex + photos.length - 1) % photos.length)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-0 bg-transparent p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--shop-accent)]" style={{ color: 'var(--shop-text)' }}><AppIcon name="chevron_left" size={20} /></button>}
            <span className="flex-1 text-center text-xs tabular-nums" aria-live="polite">{currentIndex + 1} / {photos.length}</span>
            {photos.length > 1 && <button type="button" aria-label="Следующее фото меню" onClick={() => setPreviewIndex((currentIndex + 1) % photos.length)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-0 bg-transparent p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--shop-accent)]" style={{ color: 'var(--shop-text)' }}><AppIcon name="chevron_right" size={20} /></button>}
          </div>
        </div>}
      </div>
      {(captured || updated) && <div className="mt-4 border-t pt-3 text-xs leading-5" style={{ color: 'var(--shop-muted)', borderColor: 'var(--shop-border)' }}>
        {captured && <p>Актуально на <time dateTime={menu.capturedAtUtc!}>{captured}</time></p>}
        {updated && <p>Обновлено <time dateTime={menu.updatedAtUtc!}>{updated}</time></p>}
      </div>}
      {lightboxIndex !== null && photos.length > 0 && <PhotoLightbox
        key={`${photos[0].storageKey}-${photos.length}-${lightboxIndex}`} images={photos} shopName="Меню" initialIndex={lightboxIndex} onClose={() => setLightboxIndex(null)} />}
    </div>
  </section>;
};
