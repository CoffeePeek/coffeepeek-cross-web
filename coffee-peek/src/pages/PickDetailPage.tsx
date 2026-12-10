import { useState, type CSSProperties } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getPhotoUrl } from '../api/coffeeshop';
import {
  getEditorialCollectionBySlug,
  getEditorialCollections,
  resolveEditorialCoverUrl,
  type PublicEditorialDetail,
} from '../api/editorialCollections';
import { EditorialCollectionCard } from '../components/discovery';
import '../components/discovery/Discovery.css';
import Mascot from '../components/Mascot';
import ShopPhotoPlaceholder from '../components/ShopPhotoPlaceholder';
import { ShopDetailSkeleton } from '../components/skeletons';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { brand, getThemeColors, shadow } from '../design-system';
import { usePageTitle } from '../hooks/usePageTitle';
import { prepareShareUrl, sharePublicContent } from '../lib/attribution';
import { consumeSsrPageData } from '../lib/ssrHydration';
import { checkInCountLabel } from '../utils/shopDetail';
import { ArrowLeft, ArrowRight, ChatCircleText, MapPin, ShareNetwork, Star } from '../components/Icon';

export default function PickDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const c = getThemeColors(theme);
  const [coverError, setCoverError] = useState(false);
  const [ssrDetail] = useState(() => consumeSsrPageData<PublicEditorialDetail>('pick', slug));

  const pickQuery = useQuery({
    queryKey: ['editorial-collections', 'detail', slug],
    queryFn: ({ signal }) => getEditorialCollectionBySlug(slug, signal),
    initialData: ssrDetail,
    enabled: Boolean(slug),
    staleTime: 2 * 60_000,
    retry: false,
  });

  const pick = pickQuery.data;
  const pageTitle = pick
    ? `${pick.title}${pick.cityName ? ` — ${pick.cityName}` : ''} — подборка кофеен | CoffeePeek`
    : 'Подборка кофеен';
  const pageDescription = pick?.description?.trim()
    || (pick ? `Подборка кофеен «${pick.title}» на CoffeePeek: ${pick.visibleShopCount} заведений с адресами, фото и отзывами.` : undefined);

  usePageTitle(pageTitle, {
    description: pageDescription,
    canonicalPath: pick?.canonicalPath ?? (slug ? `/picks/${encodeURIComponent(slug)}` : undefined),
    noindex: pickQuery.isError,
  });

  const relatedQuery = useQuery({
    queryKey: ['editorial-collections', 'related', pick?.cityId || 'all', slug],
    queryFn: ({ signal }) => getEditorialCollections(undefined, signal),
    enabled: Boolean(pick),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const relatedPicks = (relatedQuery.data?.items ?? []).filter(item => item.slug !== slug).slice(0, 3);

  const share = async () => {
    if (!pick) return;
    try {
      const url = await prepareShareUrl(pick.canonicalPath, 'editorial_pick');
      const outcome = await sharePublicContent({
        title: pick.title,
        text: pick.description?.trim() || `Подборка кофеен «${pick.title}» в CoffeePeek`,
        url,
      }, 'editorial_pick');
      if (outcome === 'copied') showToast('Ссылка на подборку скопирована', 'success');
    } catch (error) {
      if ((error as { name?: string })?.name !== 'AbortError') showToast('Не удалось поделиться ссылкой', 'error');
    }
  };

  const themeVars = {
    background: c.background,
    color: c.textPrimary,
    '--disc-surface': c.surface,
    '--disc-border': c.border,
    '--disc-text': c.textPrimary,
    '--disc-muted': c.textSecondary,
    '--disc-accent': brand.primary,
    '--disc-inset': theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(28,25,23,0.04)',
    '--disc-shadow': shadow.card,
    '--disc-shadow-hover': shadow.cardHover,
  } as CSSProperties;

  if (pickQuery.isPending) {
    return <ShopDetailSkeleton />;
  }

  if (pickQuery.isError || !pick) {
    const status = (pickQuery.error as { status?: number } | null)?.status;
    return (
      <div className="discovery-page" style={themeVars}>
        <main id="main-content" className="discovery-shell flex min-h-[60dvh] flex-col items-center justify-center text-center">
          <Mascot pose="astonishment" size={140} />
          <h1 className="mt-4 text-2xl font-extrabold">
            {status === 404 ? 'Подборка не найдена' : 'Подборка временно недоступна'}
          </h1>
          <p className="mt-2 max-w-md text-sm" style={{ color: c.textSecondary }}>
            {status === 404 ? 'Возможно, она скрыта или ссылка указана неверно.' : 'Не удалось загрузить подборку. Попробуйте ещё раз.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {status !== 404 && (
              <button type="button" onClick={() => void pickQuery.refetch()} className="discovery-pill-btn">
                Повторить
              </button>
            )}
            <Link to="/picks" className="discovery-pill-btn discovery-pill-btn--active">
              Все подборки
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const coverUrl = resolveEditorialCoverUrl(pick.cover?.url || pick.cover?.thumbnailUrl);

  return (
    <div className="discovery-page" style={themeVars}>
      <main id="main-content" className="discovery-shell space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Навигационная цепочка" className="flex items-center gap-2 text-sm" style={{ color: c.textSecondary }}>
            <Link
              to="/picks"
              className="inline-flex min-h-11 items-center gap-1.5 font-semibold hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#EAB308]"
              style={{ color: c.textPrimary }}
            >
              <ArrowLeft size={18} aria-hidden />
              Все подборки
            </Link>
            <span aria-hidden>/</span>
            <span className="truncate">{pick.cityName || 'Все города'}</span>
          </nav>

          <button
            type="button"
            onClick={() => void share()}
            aria-label="Поделиться подборкой"
            className="discovery-pill-btn"
          >
            <ShareNetwork size={18} aria-hidden />
            <span>Поделиться</span>
          </button>
        </div>

        <header
          className="grid gap-6 overflow-hidden rounded-[28px] border p-4 sm:p-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-center lg:gap-8"
          style={{ background: c.surface, borderColor: c.border, boxShadow: shadow.card }}
        >
          <div className="aspect-[3/2] overflow-hidden rounded-[22px]">
            {coverUrl && !coverError ? (
              <img
                src={coverUrl}
                alt={pick.title}
                className="h-full w-full object-cover"
                onError={() => setCoverError(true)}
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center p-8 text-center"
                style={{ background: 'linear-gradient(135deg, #2D241F 0%, #1A1412 65%, rgba(234, 179, 8, 0.25) 100%)' }}
              >
                <span className="font-extended text-2xl font-black text-white">{pick.title}</span>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold"
                style={{ borderColor: `${brand.primary}50`, background: `${brand.primary}18`, color: brand.primary }}
              >
                <MapPin size={13} weight="fill" aria-hidden />
                {pick.cityName || 'Все города'}
              </span>
              <span
                className="rounded-full border px-3 py-1 text-xs font-semibold"
                style={{ borderColor: c.border, color: c.textSecondary }}
              >
                Заведений: {pick.visibleShopCount ?? pick.items.length}
              </span>
            </div>

            <h1 className="font-extended text-2xl font-black tracking-tight sm:text-4xl">
              {pick.title}
            </h1>

            {pick.description?.trim() && (
              <p className="whitespace-pre-line text-base leading-relaxed" style={{ color: c.textSecondary }}>
                {pick.description.trim()}
              </p>
            )}
          </div>
        </header>

        <section aria-labelledby="pick-shops-heading" className="space-y-4">
          <h2 id="pick-shops-heading" className="text-xl font-extrabold tracking-tight sm:text-2xl">
            Кофейни в подборке
          </h2>

          {pick.items.length === 0 ? (
            <p className="text-sm" style={{ color: c.textSecondary }}>
              В этой подборке пока нет доступных заведений.
            </p>
          ) : (
            <ol className="space-y-4">
              {pick.items.map((shop, index) => {
                const path = shop.address?.canonicalPath || (shop.address?.slug ? `/coffee-shops/${shop.address.slug}` : '');
                const photo = shop.coverPhoto ? getPhotoUrl(shop.coverPhoto, 'card') : '';
                const hasRating = typeof shop.rating === 'number' && Number.isFinite(shop.rating) && shop.rating >= 1 && (shop.checkInCount ?? 0) > 0;
                const addressText = [shop.cityName, shop.streetAddress].filter(Boolean).join(', ');
                const cardInner = (
                  <div className="grid gap-4 p-4 sm:grid-cols-[220px_minmax(0,1fr)] sm:items-center sm:gap-6 sm:p-5">
                    <div className="relative aspect-[16/10] overflow-hidden rounded-[20px]">
                      {photo ? (
                        <img src={photo} alt={shop.name} loading="lazy" className="discovery-card-photo h-full w-full object-cover" />
                      ) : (
                        <ShopPhotoPlaceholder />
                      )}
                      <span className="discovery-pill-glass absolute left-2.5 top-2.5">
                        #{String(index + 1).padStart(2, '0')}
                      </span>
                      {shop.isOpen === true && (
                        <span className="discovery-pill-glass absolute right-2.5 top-2.5">
                          <span className="h-2 w-2 rounded-full bg-[#22C55E]" aria-hidden />
                          Открыто
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="min-w-0 flex-1 break-words text-xl font-extrabold tracking-tight group-hover:underline">
                          {shop.name}
                        </h3>
                        {hasRating && (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold"
                            style={{ borderColor: c.border, color: c.textPrimary }}
                          >
                            <Star size={14} weight="fill" color={brand.primary} aria-hidden />
                            {shop.rating!.toFixed(1)} · {checkInCountLabel(shop.checkInCount ?? 0)}
                          </span>
                        )}
                      </div>

                      {addressText && (
                        <p className="flex items-start gap-1.5 text-sm" style={{ color: c.textSecondary }}>
                          <MapPin size={16} weight="fill" color={brand.goldWarm} className="mt-0.5 shrink-0" aria-hidden />
                          <span>{addressText}</span>
                        </p>
                      )}

                      {shop.note?.trim() && (
                        <blockquote
                          className="flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-sm leading-relaxed"
                          style={{
                            borderColor: `${brand.goldWarm}40`,
                            background: theme === 'dark' ? 'rgba(234, 179, 8, 0.07)' : 'rgba(212, 168, 75, 0.08)',
                            color: c.textPrimary,
                          }}
                        >
                          <ChatCircleText size={18} color={brand.goldWarm} className="mt-0.5 shrink-0" aria-hidden />
                          <span>{shop.note.trim()}</span>
                        </blockquote>
                      )}
                    </div>
                  </div>
                );

                return (
                  <li key={shop.shopId || path || index}>
                    {path ? (
                      <Link to={path} className="discovery-card group">
                        {cardInner}
                      </Link>
                    ) : (
                      <article className="discovery-card">{cardInner}</article>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {relatedPicks.length > 0 && (
          <section aria-labelledby="related-picks-heading" className="space-y-4 border-t pt-8" style={{ borderColor: c.border }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="related-picks-heading" className="text-xl font-extrabold tracking-tight sm:text-2xl">
                Другие подборки
              </h2>
              <Link
                to="/picks"
                className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
                style={{ color: brand.primary }}
              >
                Все подборки <ArrowRight size={16} aria-hidden />
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {relatedPicks.map(item => (
                <EditorialCollectionCard key={item.slug} item={item} />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
