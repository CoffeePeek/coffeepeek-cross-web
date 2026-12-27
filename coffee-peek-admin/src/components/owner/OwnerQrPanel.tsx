import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import type { PublishedShop } from '../../api/admin/shops';
import { readLoyaltySetup, readPrintedQr } from '../../api/loyalty';
import { getErrorMessage } from '../../utils/errors';
import { imagePdf } from '../../utils/imagePdf';
import { drawPoster, posterBenefit, posterFormats, posterPixels, type PosterFormat } from '../../utils/qrPoster';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { LoadError } from '../ui/LoadError';
import { LoyaltyBaristas } from './LoyaltyBaristas';
import { ownerSectionPath } from './OwnerWorkspace';
import './OwnerQrPanel.css';

export function OwnerQrPanel({ shop, accountId }: { shop: PublishedShop; accountId: string }) {
  const published = Boolean(shop.publicSlug) && !shop.isHidden && shop.status === 'Active';
  const qr = useQuery({
    queryKey: ['owner-printed-qr', accountId, shop.id],
    queryFn: ({ signal }) => readPrintedQr(shop.id, signal),
    enabled: published,
    staleTime: 0,
  });
  // Not the loyalty page's own query: refreshing that one would change the revision under an unsaved form.
  const loyalty = useQuery({
    queryKey: ['owner-qr-program', accountId, shop.id],
    queryFn: ({ signal }) => readLoyaltySetup(shop.id, signal),
    enabled: published,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  if (!published) return <Card className="p-5">QR доступен только для открытой кофейни с опубликованной карточкой.</Card>;
  if (qr.isError) return <LoadError message={getErrorMessage(qr.error, 'Не удалось загрузить QR')} onRetry={() => void qr.refetch()} retrying={qr.isFetching} />;
  if (!qr.data || loyalty.isPending) return <p role="status" className="text-sm text-text-muted">Готовим QR…</p>;

  const program = loyalty.data?.blocked ? null : loyalty.data?.program ?? null;
  const business = loyalty.data?.business;
  const phoneOnly = program?.status === 'Active' && program.publishedRule?.printedQrStamps === false;
  return (
    <div className="space-y-4">
      {loyalty.isError && <LoadError message="Не удалось загрузить программу лояльности. QR можно напечатать без текста о выгоде."
        onRetry={() => void loyalty.refetch()} retrying={loyalty.isFetching} />}
      {phoneOnly && <Card className="p-4 text-sm">
        Этот QR откроет чекин, но штамп не поставит: в программе разрешён только QR с телефона бариста.{' '}
        <Link className="font-medium underline" to={ownerSectionPath(shop.id, 'loyalty')}>Изменить условия</Link>
      </Card>}
      <PosterEditor url={qr.data.url} shopName={qr.data.shopName} fileName={`QR-${shop.publicSlug}`} benefit={posterBenefit(program)} />
      {loyalty.data && !business && <Card className="p-4 text-sm">
        Чтобы бариста показывал QR на своём телефоне, сначала сохраните программу лояльности.{' '}
        <Link className="font-medium underline" to={ownerSectionPath(shop.id, 'loyalty')}>Настроить программу</Link>
      </Card>}
      {business?.shopIds.length === 1 && <LoyaltyBaristas shopId={shop.id} accountId={accountId} />}
    </div>
  );
}

type Sheet = { blob: Blob; source: string; format: PosterFormat };

function PosterEditor({ url, shopName, fileName, benefit }: { url: string; shopName: string; fileName: string; benefit: string | null }) {
  const [format, setFormat] = useState<PosterFormat>('A4');
  const [withBenefit, setWithBenefit] = useState(true);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shownBenefit = withBenefit ? benefit : null;

  useEffect(() => {
    let current = true;
    let source = '';
    setSheet(null);
    setError(null);
    drawPoster({ url, shopName, benefit: shownBenefit }, format).then((blob) => {
      if (!current) return;
      source = URL.createObjectURL(blob);
      setSheet({ blob, source, format });
    }).catch((reason: unknown) => { if (current) setError(getErrorMessage(reason, 'Не удалось подготовить лист')); });
    return () => {
      current = false;
      if (source) URL.revokeObjectURL(source);
    };
  }, [url, shopName, shownBenefit, format]);

  const download = async ({ blob, format: size }: Sheet) => {
    try {
      const pdf = imagePdf(new Uint8Array(await blob.arrayBuffer()), posterPixels(size), posterFormats[size]);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(pdf);
      link.download = `${fileName}-${size}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    } catch (reason) {
      setError(getErrorMessage(reason, 'Не удалось подготовить PDF'));
    }
  };

  return (
    <Card className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-6">
        <p className="text-sm">Гость наводит камеру телефона, и в приложении открывается чекин вашей кофейни. Код постоянный и не истекает.</p>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-semibold">Размер</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(posterFormats) as PosterFormat[]).map((key) => (
              <label key={key} className="flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border border-border-light p-3 text-sm has-checked:border-primary has-checked:bg-primary/15 has-focus-visible:ring-2 has-focus-visible:ring-focus dark:border-border-dark">
                <input type="radio" name="poster-format" className="mt-0.5 accent-primary" checked={format === key} onChange={() => setFormat(key)} />
                <span><span className="block font-medium">{posterFormats[key].label}</span><span className="text-text-muted">{posterFormats[key].hint}</span></span>
              </label>
            ))}
          </div>
          {format !== 'A4' && <p className="mt-2 text-sm text-text-muted">Если печатаете на листе A4, выберите масштаб 100% и обрежьте лист.</p>}
        </fieldset>
        {benefit && <label className="flex min-h-11 cursor-pointer items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={withBenefit} onChange={(event) => setWithBenefit(event.target.checked)} />
          <span><span className="block font-medium">Написать о выгоде</span>
            <span className="text-text-muted">{benefit}. Если измените условия, напечатайте лист заново.</span></span>
        </label>}
        {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button className="min-h-11 sm:min-h-9" disabled={!sheet} onClick={() => window.print()}>Напечатать</Button>
          <Button className="min-h-11 sm:min-h-9" variant="secondary" disabled={!sheet} onClick={() => sheet && void download(sheet)}>Скачать PDF</Button>
        </div>
      </div>
      <div className="mx-auto w-full max-w-80">
        {sheet ? <img src={sheet.source} alt={`Лист ${sheet.format}: «${shopName}», QR для чекина${shownBenefit ? `, ${shownBenefit}` : ''}`}
          className="w-full rounded-lg border border-border-light bg-white dark:border-border-dark" />
          : !error && <p role="status" className="text-sm text-text-muted">Готовим лист…</p>}
      </div>
      {sheet && createPortal(<div className="qr-print">
        <style>{`@page { size: ${posterFormats[sheet.format].width}mm ${posterFormats[sheet.format].height}mm; margin: 0; }`}</style>
        <img src={sheet.source} alt="" />
      </div>, document.body)}
    </Card>
  );
}
