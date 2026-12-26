import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { getPhotoUrl, type DetailedCoffeeShop } from '../../api/coffeeshop';
import { AppIcon, BeanPriceMarks } from '../icons';
import { CaretDown, Check, Clock, Coffee, X } from '../Icon';
import { formatDayOfWeek } from '../../utils/shopUtils';
import { getShopSchedule } from '../../utils/shopDetail';
import { useTheme } from '../../contexts/ThemeContext';
import { getThemeColors } from '../../design-system';

export function ShopDescription({ description }: { description?: string }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  if (!description?.trim()) return null;
  const long = description.length > 240 || description.split('\n').length > 3;
  return <section>
    <h2 className="shop-section-heading">О кофейне.</h2>
    <div className="shop-detail-card shop-description">
      <p id={id} className={long && !expanded ? 'shop-description-preview' : ''}>{description}</p>
      {long && <button type="button" className="shop-text-button" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(value => !value)}>{expanded ? 'Свернуть' : 'Читать дальше'}<CaretDown size={16} className={expanded ? 'rotate-180' : ''} /></button>}
    </div>
  </section>;
}

export function ShopCoffeeDetails({ shop }: { shop: DetailedCoffeeShop }) {
  return <div className="shop-coffee-details">
    {!!shop.roasters?.length && <section className="shop-roasters-section"><h2 className="shop-section-heading">Обжарщики.</h2>
      <div className="shop-detail-card shop-roasters">{shop.roasters.map(roaster => {
        const photo = roaster.coverPhoto ? getPhotoUrl(roaster.coverPhoto, 'thumbnail') : roaster.photoUrl;
        const roasterPath = roaster.publicAddress?.canonicalPath || (roaster.id ? `/roasters/${encodeURIComponent(roaster.id)}` : '');
        const content = <>
          {photo ? <img src={photo} alt="" loading="lazy" /> : <span className="shop-roaster-placeholder"><Coffee size={26} /></span>}
          <span>{roaster.name}</span>
        </>;
        return roasterPath
          ? <Link key={roaster.id} to={roasterPath} className="shop-roaster-row hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]">{content}</Link>
          : <div key={roaster.id} className="shop-roaster-row">{content}</div>;
      })}</div>
    </section>}
    {([['Зёрна', shop.beans], ['Оборудование', shop.equipments]] as const).map(([title, items]) => items?.length ? <section key={title}>
      <h2 className="shop-section-heading">{title}.</h2>
      <ul className="shop-detail-card shop-catalog-chips">{items.map(item => <li key={item.id}>{item.name}</li>)}</ul>
    </section> : null)}
  </div>;
}

export function ShopHours({ shop, now, expanded, onToggle }: { shop: DetailedCoffeeShop; now: number; expanded: boolean; onToggle: () => void }) {
  const id = useId();
  const schedule = getShopSchedule(shop, now);
  const hasDays = schedule.schedules.length > 0 || schedule.closedDays.length > 0;
  if (!hasDays && schedule.isOpen === undefined) return null;
  return <section className="shop-hours">
    <h2 className="shop-section-heading">Часы работы.</h2>
    <div className="shop-detail-card">
      {hasDays ? <button type="button" className="shop-hours-toggle" aria-expanded={expanded} aria-controls={id} onClick={onToggle}>
        <Clock size={24} aria-hidden /><span>{schedule.label}</span><CaretDown size={18} className={expanded ? 'rotate-180' : ''} />
      </button> : <p className="shop-hours-toggle"><Clock size={24} aria-hidden /><span>{schedule.label}</span></p>}
      {expanded && <dl id={id} className="shop-schedule">{Array.from({ length: 7 }, (_, day) => {
        const intervals = schedule.schedules.filter(item => item.dayOfWeek === day);
        return <div key={day} className={schedule.currentDay === day ? 'shop-schedule-today' : ''}>
          <dt>{formatDayOfWeek(day)}{schedule.currentDay === day && <span className="sr-only"> — сегодня</span>}</dt>
          <dd>{intervals.length ? intervals.map(item => `${item.openTime} – ${item.closeTime}`).join('\n') : schedule.closedDays.includes(day) ? 'Закрыто' : 'Не указано'}</dd>
        </div>;
      })}</dl>}
    </div>
  </section>;
}

export function ShopFeatures({ shop, expanded, onToggle }: { shop: DetailedCoffeeShop; expanded: boolean; onToggle: () => void }) {
  const id = useId();
  const features = [
    ...(shop.brewMethods ?? []).map(item => ({ key: `brew-${item.id}`, name: item.name, icon: `brew:${item.name}` })),
    ...(shop.tags ?? []).map(item => ({ key: `tag-${item.id}`, name: item.name, icon: `tag:${item.slug}` })),
  ];
  if (!features.length) return null;
  return <section>
    <h2 className="shop-section-heading">Особенности.</h2>
    <div className="shop-detail-card shop-features-card">
      <ul id={id} className="shop-features">{(expanded ? features : features.slice(0, 5)).map(feature => <li key={feature.key}><AppIcon name={feature.icon} size={28} /><span>{feature.name}</span></li>)}</ul>
      {features.length > 5 && <button type="button" className="shop-features-toggle" aria-expanded={expanded} aria-controls={id} onClick={onToggle}>{expanded ? 'Свернуть' : `Показать все (${features.length})`}<CaretDown size={17} className={expanded ? 'rotate-180' : ''} /></button>}
    </div>
  </section>;
}

const prices = [
  { count: 1, title: 'До 8 BYN', hint: 'Невысокая стоимость' },
  { count: 2, title: 'Около 8 BYN', hint: 'Средняя стоимость' },
  { count: 3, title: 'Больше 8 BYN', hint: 'Выше средней' },
];

export function ShopPriceInfo({ tier, onClose }: { tier: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { theme } = useTheme();
  const colors = getThemeColors(theme);
  useEffect(() => {
    const element = dialog.current;
    const focus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => { element?.close(); document.body.style.overflow = overflow; if (focus?.isConnected) focus.focus({ preventScroll: true }); };
  }, []);
  if (typeof document === 'undefined') return null;
  return createPortal(<dialog ref={dialog} className="shop-price-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose(); }}
    style={{ background: colors.surface, color: colors.textPrimary, borderColor: colors.border }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose();
    }}>
    <div className="shop-price-header"><h2 id={id}>Стоимость.</h2><button type="button" aria-label="Закрыть пояснение стоимости" onClick={onClose}><X size={22} /></button></div>
    <p className="shop-price-description" style={{ color: colors.textSecondary }}>Ориентир — цена капучино в кофейне.</p>
    <ul className="shop-price-levels">{prices.map(price => <li key={price.count} className={Math.min(tier, 3) === price.count ? 'shop-price-selected' : ''}>
      <BeanPriceMarks count={price.count} size={17} color="#D4A84B" /><div><strong>{price.title}</strong><span style={{ color: colors.textSecondary }}>{price.hint}</span></div>
      {Math.min(tier, 3) === price.count && <Check size={22} aria-label="Категория этой кофейни" />}
    </li>)}</ul>
  </dialog>, document.body);
}
