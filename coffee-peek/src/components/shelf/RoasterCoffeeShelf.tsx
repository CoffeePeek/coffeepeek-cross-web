import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { getRoasterBySlug, getRoasterCoffeeShelfPage, type RoasterCoffeeShelf as ShelfDto, type RoasterShelfBag } from '../../api/coffeeshop';
import { useFeatureExposure } from '../../hooks/useFeatureExposure';
import { captureAnalyticsEvent } from '../../lib/analytics';
import { Coffee } from '../Icon';
import { webHref } from '../../utils/shopUtils';
import GlassShelfRail from './GlassShelfRail';
import { appendShelf, shelfChanged, shelfPrice, startShelf, type ShelfSnapshot } from './roasterShelfState';
import './RoasterCoffeeShelf.css';

function BagImage({ image }: Pick<RoasterShelfBag, 'image'>) {
  const [cutoutFailed, setCutoutFailed] = useState(false);
  const [cardFailed, setCardFailed] = useState(false);
  const cutout = image.presentation === 'cutout' && !cutoutFailed && image.cutoutUrl;
  const ratio = image.aspectRatio && Number.isFinite(image.aspectRatio)
    ? Math.max(0.35, Math.min(1.65, image.aspectRatio)) : 0.72;

  return (
    <div className="roaster-shelf__stage">
      {cutout ? (
        <span className="roaster-shelf__cutout" style={{ '--bag-ratio': ratio } as CSSProperties}>
          <img src={cutout} alt="" decoding="async" loading="lazy" onError={() => setCutoutFailed(true)} />
        </span>
      ) : (
        <span className="roaster-shelf__card">
          {!cardFailed && image.fallbackUrl ? (
            <img src={image.fallbackUrl} alt="" decoding="async" loading="lazy" onError={() => setCardFailed(true)} />
          ) : <Coffee size={29} aria-hidden="true" />}
        </span>
      )}
    </div>
  );
}

function trackAssortment(action: 'select' | 'view_all' | 'website') {
  captureAnalyticsEvent('entity_content_interacted', { entity_type: 'roaster', section: 'assortment', action });
}

function Bag({ bag, preview }: { bag: RoasterShelfBag; preview: boolean }) {
  const [price, weight] = (shelfPrice(bag) ?? '').split(' · ');
  const contents = (
    <>
      <BagImage key={`${bag.image.presentation}:${bag.image.cutoutUrl ?? ''}:${bag.image.fallbackUrl ?? ''}`} image={bag.image} />
      <span className="roaster-shelf__caption">
        <span className="roaster-shelf__name">{bag.name}</span>
        {bag.subtitle && <span className="roaster-shelf__subtitle">{bag.subtitle}</span>}
        {price && <span className="roaster-shelf__price">
          <span>{price}</span>{weight && <><span className="roaster-shelf__price-separator"> · </span><span>{weight}</span></>}
        </span>}
      </span>
    </>
  );

  return (
    <li className="roaster-shelf__slot">
      {preview ? <div>{contents}</div> : (
        <Link to={`/coffees/${encodeURIComponent(bag.slug)}`} state={{ analytics: { source: 'related' } }}
          onClick={() => trackAssortment('select')}>
          {contents}
        </Link>
      )}
    </li>
  );
}

function ShelfRow({ items, preview = false }: { items: RoasterShelfBag[]; preview?: boolean }) {
  return (
    <div className="roaster-shelf__row">
      <GlassShelfRail />
      <ul className="roaster-shelf__slots" role="list">
        {items.map(bag => <Bag key={bag.id} bag={bag} preview={preview} />)}
      </ul>
    </div>
  );
}

type LoadState = 'idle' | 'more' | 'refresh' | 'moreError' | 'refreshError';

export default function RoasterCoffeeShelf({ slug, initialShelf, website, dark, active, onShelfRefreshed }: {
  slug: string; initialShelf?: ShelfDto | null; website?: string | null; dark: boolean; active: boolean;
  onShelfRefreshed: (shelf: ShelfDto) => void;
}) {
  const [loaded, setLoaded] = useState<ShelfSnapshot | null>();
  const [status, setStatus] = useState<LoadState>('idle');
  const [updated, setUpdated] = useState(false);
  const inFlight = useRef<AbortController | null>(null);
  useEffect(() => () => {
    inFlight.current?.abort();
    inFlight.current = null;
  }, []);

  const shelf = loaded === undefined ? initialShelf && startShelf(initialShelf) : loaded;
  const exposureRef = useFeatureExposure<HTMLElement>('roaster_assortment', 'roaster_detail', active && Boolean(shelf?.items.length));
  const pending = status === 'more' || status === 'refresh';

  async function load(refresh = false) {
    if (inFlight.current) return;
    if (!refresh && (!shelf?.hasMore || !shelf.shelfVersion)) return;
    const controller = new AbortController();
    const { signal } = controller;
    inFlight.current = controller;
    if (!refresh) trackAssortment('view_all');
    setStatus(refresh ? 'refresh' : 'more');
    async function reload() {
      setLoaded(null);
      setStatus('refresh');
      setUpdated(false);
      const { data } = await getRoasterBySlug(slug, signal);
      if (signal.aborted) return;
      if (!data.coffeeShelf) throw new Error('Coffee shelf missing after refresh');
      setLoaded(startShelf(data.coffeeShelf));
      onShelfRefreshed(data.coffeeShelf);
      setUpdated(true);
      setStatus('idle');
    }
    try {
      if (refresh) await reload();
      else if (shelf) {
        let page;
        try {
          page = await getRoasterCoffeeShelfPage(slug, shelf.nextOffset, shelf.shelfVersion, signal);
        } catch (error) {
          if (!shelfChanged(error)) throw error;
          if (!signal.aborted) {
            refresh = true;
            await reload();
          }
        }
        if (page && !signal.aborted) {
          if (page.shelfVersion !== shelf.shelfVersion) {
            refresh = true;
            await reload();
          } else {
            if (page.offset !== shelf.nextOffset || (page.hasMore && !page.items.length)) {
              throw new Error('Unexpected coffee shelf page');
            }
            setLoaded(appendShelf(shelf, page));
            setUpdated(false);
            setStatus('idle');
          }
        }
      }
    } catch {
      if (!signal.aborted) setStatus(refresh ? 'refreshError' : 'moreError');
    } finally {
      if (inFlight.current === controller) inFlight.current = null;
    }
  }

  const safeWebsite = webHref(website);
  const rows = shelf?.items ?? [];
  const showEmpty = !shelf?.totalAvailableCount && status !== 'refresh' && status !== 'refreshError';
  return (
    <section ref={exposureRef} aria-label="Ассортимент кофе" data-theme={dark ? 'dark' : 'light'}
      className="roaster-shelf" aria-busy={pending}>
      {updated && <p role="status" className="roaster-shelf__notice">Ассортимент обновился</p>}
      {showEmpty && (
        <div className="profile-panel roaster-shelf__empty">
          <p>{shelf ? 'Пока нет кофе в наличии' : 'Ассортимент пока недоступен'}</p>
          {safeWebsite && <a href={safeWebsite} target="_blank" rel="noopener noreferrer"
            className="discovery-pill-btn" onClick={() => trackAssortment('website')}>Сайт обжарщика</a>}
        </div>
      )}
      {Array.from({ length: Math.ceil(rows.length / 3) }, (_, row) => (
        <ShelfRow key={row} items={rows.slice(row * 3, row * 3 + 3)} />
      ))}
      {shelf?.hasMore && (
        <div className="roaster-shelf__reveal">
          {shelf.previewItems.length > 0 && (
            <div className="roaster-shelf__preview" aria-hidden="true">
              <ShelfRow items={shelf.previewItems} preview />
            </div>
          )}
          <div className="roaster-shelf__action">
            {status === 'moreError' && <p role="status">Не удалось загрузить ещё кофе</p>}
            {status === 'more' && <span className="sr-only" role="status">Загружаем ещё позиции</span>}
            <button type="button" className="discovery-pill-btn" onClick={() => void load()} disabled={pending}>
              {status === 'more' && <span className="roaster-shelf__spinner" aria-hidden="true" />}
              {status === 'moreError' ? 'Повторить' : 'Показать всё'}
            </button>
          </div>
        </div>
      )}
      {status === 'refresh' && <p className="roaster-shelf__notice" role="status">Обновляем ассортимент…</p>}
      {status === 'refreshError' && (
        <div className="roaster-shelf__notice">
          <p role="status">Не удалось обновить ассортимент</p>
          <button type="button" className="discovery-pill-btn" onClick={() => void load(true)}>Повторить</button>
        </div>
      )}
    </section>
  );
}
