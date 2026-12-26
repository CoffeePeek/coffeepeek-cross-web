import { Suspense, useEffect, useRef, useState } from 'react';
import type { ShopFilters } from '../../utils/catalogSearch';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { CheckCircle, Clock, Coffee, Crosshair, Heart, Sparkle, Star, Storefront } from '../Icon';

const AppDownloadDialog = lazyWithRetry(() => import('../mobile-app/AppDownloadDialog'));

export const SHOP_TYPES: Array<{ value: NonNullable<ShopFilters['type']>; label: string }> = [
  { value: 'specialty', label: 'Specialty' },
  { value: 'coffee-bar', label: 'Кофейня' },
  { value: 'cafe', label: 'Кафе' },
];

export function ShopQuickFilters({ filters, onChange }: { filters: ShopFilters; onChange: (filters: ShopFilters) => void }) {
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [appOpen, setAppOpen] = useState(false);
  const latest = useRef({ filters, onChange });
  const locationRequest = useRef(0);
  useEffect(() => { latest.current = { filters, onChange }; }, [filters, onChange]);
  useEffect(() => () => { locationRequest.current += 1; }, []);
  const nearby = Boolean(filters.origin);
  const chipClass = (active: boolean) => `discovery-pill-btn ${active ? 'discovery-pill-btn--active' : ''}`;

  const toggleNearby = () => {
    setLocationNotice(null);
    if (nearby) {
      onChange({ ...filters, origin: undefined, radiusKm: undefined });
      return;
    }
    if (!navigator.geolocation) {
      setLocationNotice('Геолокация недоступна. Выберите город в фильтрах.');
      return;
    }
    const request = ++locationRequest.current;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(position => {
      if (request !== locationRequest.current) return;
      setLocating(false);
      const current = latest.current;
      current.onChange({ ...current.filters, origin: { latitude: position.coords.latitude, longitude: position.coords.longitude }, radiusKm: 3 });
    }, () => {
      if (request !== locationRequest.current) return;
      setLocating(false);
      setLocationNotice('Не удалось определить местоположение. Проверьте разрешение на геолокацию.');
    }, { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 });
  };

  return <>
    <div className="discovery-quick-filters" role="group" aria-label="Быстрые фильтры кофеен">
      <button type="button" className={chipClass(nearby)} aria-pressed={nearby} aria-busy={locating} disabled={locating} onClick={toggleNearby}>
        <Crosshair size={18} className={locating ? 'motion-safe:animate-pulse' : ''} aria-hidden />Рядом
      </button>
      <button type="button" className={chipClass(Boolean(filters.isOpen))} aria-pressed={Boolean(filters.isOpen)} onClick={() => onChange({ ...filters, isOpen: filters.isOpen ? undefined : true })}>
        <Clock size={18} aria-hidden />Открыто
      </button>
      <button type="button" className={chipClass(Boolean(filters.isNew))} aria-pressed={Boolean(filters.isNew)} onClick={() => onChange({ ...filters, isNew: filters.isNew ? undefined : true })}>
        <Sparkle size={18} aria-hidden />Новые
      </button>
      <button type="button" className={chipClass(false)} aria-haspopup="dialog" aria-controls="app-download-dialog" title="Личные посещения в приложении" onClick={() => setAppOpen(true)}>
        <CheckCircle size={18} aria-hidden />Уже был
      </button>
      <button type="button" className={chipClass(false)} aria-haspopup="dialog" aria-controls="app-download-dialog" title="Личное избранное в приложении" onClick={() => setAppOpen(true)}>
        <Heart size={18} aria-hidden />Избранное
      </button>
      {SHOP_TYPES.map(({ value, label }) => {
        const Icon = value === 'specialty' ? Star : value === 'coffee-bar' ? Coffee : Storefront;
        return <button key={value} type="button" className={chipClass(filters.type === value)} aria-pressed={filters.type === value}
          onClick={() => onChange({ ...filters, type: filters.type === value ? undefined : value })}>
          <Icon size={18} aria-hidden />{label}
        </button>;
      })}
    </div>
    {locationNotice && <p role="status" className="text-callout">{locationNotice}</p>}
    {appOpen && <Suspense fallback={null}><AppDownloadDialog open={appOpen} onClose={() => setAppOpen(false)} /></Suspense>}
  </>;
}
