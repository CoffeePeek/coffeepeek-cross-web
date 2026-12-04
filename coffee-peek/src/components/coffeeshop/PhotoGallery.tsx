import { useRef, useState, type ReactNode } from 'react';
import { type DetailedCoffeeShop, getPhotoUrl } from '../../api/coffeeshop';
import PhotoLightbox from '../PhotoLightbox';
import ShopPhotoPlaceholder from '../ShopPhotoPlaceholder';
import { CaretLeft, CaretRight, Images } from '../Icon';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { useFeatureExposure } from '../../hooks/useFeatureExposure';
import { shopTypeLabel } from '../../utils/shopDetail';

export function PhotoGallery({ shop, actions, children }: { shop: DetailedCoffeeShop; actions: ReactNode; children: ReactNode }) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const slides = useRef<Array<HTMLButtonElement | null>>([]);
  const photos = [...(shop.photos ?? [])]
    .sort((a, b) => (a.sortIndex ?? Number.MAX_SAFE_INTEGER) - (b.sortIndex ?? Number.MAX_SAFE_INTEGER))
    .filter(photo => photo.urls?.detail || photo.fullUrl);
  const exposureRef = useFeatureExposure<HTMLDivElement>('shop_photos', 'shop_detail', photos.length > 0);
  const type = shopTypeLabel(shop.type);
  const current = Math.min(page, Math.max(0, photos.length - 1));
  const goTo = (index: number, focus = false) => {
    const next = Math.max(0, Math.min(photos.length - 1, index));
    if (focus) slides.current[next]?.focus({ preventScroll: true });
    viewport.current?.scrollTo({ left: next * viewport.current.clientWidth,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  return <section className="shop-hero" aria-label={`Фото кофейни ${shop.name}`}>
    {photos.length ? <div ref={exposureRef} className="shop-hero-gallery">
      <div ref={viewport} className="shop-hero-viewport" role="region" aria-roledescription="карусель" aria-label="Фотографии кофейни"
        onScroll={event => {
          const element = event.currentTarget;
          setPage(Math.min(photos.length - 1, Math.max(0, Math.round(element.scrollLeft / element.clientWidth))));
        }} onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault(); goTo(current + (event.key === 'ArrowLeft' ? -1 : 1), true);
          }
        }}>
        {photos.map((photo, index) => <button ref={element => { slides.current[index] = element; }} key={photo.id ?? photo.storageKey ?? index} type="button"
          className="shop-hero-slide" tabIndex={index === current ? 0 : -1} aria-label={`Открыть фото ${index + 1} из ${photos.length}`}
          onClick={() => { captureAnalyticsEvent('shop_content_interacted', { section: 'photos', action: 'open' }); setLightboxIndex(index); }}>
          <img src={getPhotoUrl(photo, 'detail')} alt={`${shop.name} — фото ${index + 1}`} loading={index === 0 ? 'eager' : 'lazy'} draggable={false} />
        </button>)}
      </div>
    </div> : <ShopPhotoPlaceholder fontSize={30} />}
    <div className="shop-hero-shade" />
    <div className="shop-hero-actions">{actions}</div>
    {photos.length > 1 && <div className="shop-hero-arrows">
      <button type="button" className="shop-photo-arrow" aria-label="Предыдущее фото кофейни" disabled={current === 0} onClick={() => goTo(current - 1)}><CaretLeft size={22} /></button>
      <button type="button" className="shop-photo-arrow" aria-label="Следующее фото кофейни" disabled={current === photos.length - 1} onClick={() => goTo(current + 1)}><CaretRight size={22} /></button>
    </div>}
    <div className="shop-hero-caption">
      <div className="shop-hero-identity">{children}</div>
      <div className="shop-hero-meta">
        {type && <span className="shop-photo-badge">{type}</span>}
        {photos.length > 0 && <span className="shop-photo-badge" aria-live="polite" aria-atomic="true"><Images size={15} aria-hidden />{current + 1} / {photos.length}</span>}
      </div>
    </div>
    {lightboxIndex !== null && photos.length > 0 && <PhotoLightbox key={photos.map(photo => photo.id ?? photo.storageKey ?? photo.fullUrl).join('|')} images={photos} shopName={shop.name} initialIndex={Math.min(lightboxIndex, photos.length - 1)} onClose={() => setLightboxIndex(null)} />}
  </section>;
}
