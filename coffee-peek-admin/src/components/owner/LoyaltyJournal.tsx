import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiRequestError } from '../../api/core/types';
import {
  cancelLoyaltyStamp, readLoyaltySummary, readLoyaltyVisits,
  type LoyaltyFlaggedGuest, type LoyaltyVisit, type LoyaltyVisitPage,
} from '../../api/loyaltyJournal';
import { getErrorMessage } from '../../utils/errors';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { LoadError } from '../ui/LoadError';
import { NativeSelect } from '../ui/NativeSelect';

const MAX_REASON = 500;
const periods = [[7, '7 дней'], [30, '30 дней'], [90, '90 дней'], [365, 'год']] as const;
const dateTime = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const time = (value: string) => dateTime.format(new Date(value));
const guestName = (guestId: string) => `Гость ${guestId.slice(-6).toUpperCase()}`;
const drinkName = ({ drink }: LoyaltyVisit) => drink.nameRu || drink.nameEn || drink.slug || 'Напиток удалён из каталога';

export function LoyaltyJournal({ shopId, accountId }: { shopId: string; accountId: string }) {
  const client = useQueryClient();
  const [days, setDays] = useState(30);
  const [guestId, setGuestId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<LoyaltyVisit | null>(null);
  const summaryKey = ['loyalty-summary', accountId, shopId] as const;
  const visitsKey = ['loyalty-visits', accountId, shopId] as const;
  const summary = useQuery({
    queryKey: [...summaryKey, days],
    queryFn: ({ signal }) => readLoyaltySummary(shopId, days, signal),
    staleTime: 0,
  });
  const visits = useInfiniteQuery({
    queryKey: [...visitsKey, guestId],
    queryFn: ({ pageParam, signal }) => readLoyaltyVisits(shopId, guestId, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: 0,
  });
  const refresh = () => {
    void client.invalidateQueries({ queryKey: summaryKey });
    void client.invalidateQueries({ queryKey: visitsKey });
  };
  const items = visits.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <section aria-labelledby="loyalty-journal" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="loyalty-journal" className="text-lg font-semibold">Журнал</h2>
        <Button className="min-h-11 sm:min-h-9" variant="secondary" loading={summary.isRefetching || visits.isRefetching} onClick={refresh}>Обновить</Button>
      </div>

      <Card className="space-y-4 p-4 sm:p-6">
        <label className="flex items-center gap-3 text-sm font-medium">Итоги за
          <NativeSelect className="h-11 sm:h-9" value={days} onChange={(event) => setDays(Number(event.target.value))}>
            {periods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </NativeSelect>
        </label>
        {summary.data ? <>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Total label="Штампы" value={summary.data.stamps} />
            <Total label="Напитки с выгодой" value={summary.data.benefits} />
            <Total label="Гости" value={summary.data.guests} />
            <Total label="Отменено штампов" value={summary.data.cancelledStamps} />
          </dl>
          {summary.data.flaggedGuests.length > 0 && <FlaggedGuests guests={summary.data.flaggedGuests} onSelect={setGuestId} />}
        </> : summary.isError
          ? <LoadError message={getErrorMessage(summary.error, 'Не удалось загрузить итоги')} onRetry={() => void summary.refetch()} retrying={summary.isFetching} />
          : <p role="status" className="text-sm text-text-muted">Считаем итоги…</p>}
      </Card>

      <Card className="p-4 sm:p-6">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 sm:min-h-9">
          <h3 className="text-sm font-semibold">{guestId ? guestName(guestId) : 'Все напитки'}</h3>
          {guestId && <Button variant="ghost" className="min-h-11 sm:min-h-9" onClick={() => setGuestId(null)}>Показать всех</Button>}
        </div>
        {items.length > 0 && <ul className="divide-y divide-border-light dark:divide-border-dark">
          {items.map((visit) => <Visit key={visit.visitId} visit={visit} onGuest={guestId ? undefined : setGuestId} onCancel={setCancelling} />)}
        </ul>}
        {visits.isPending && <p role="status" className="text-sm text-text-muted">Загружаем журнал…</p>}
        {visits.isSuccess && !items.length && <p className="text-sm text-text-muted">Здесь появятся напитки, которые гости подтвердят после скана QR.</p>}
        {visits.isError ? <LoadError message={getErrorMessage(visits.error, 'Не удалось загрузить журнал')} retrying={visits.isFetching}
          onRetry={() => void (visits.isFetchNextPageError ? visits.fetchNextPage() : visits.refetch())} />
          : visits.hasNextPage && <Button className="mt-3 min-h-11 w-full sm:min-h-9 sm:w-auto" variant="secondary"
            loading={visits.isFetchingNextPage} onClick={() => void visits.fetchNextPage()}>Показать ещё</Button>}
      </Card>

      {cancelling && <CancelStamp key={cancelling.visitId} shopId={shopId} visit={cancelling} onClose={() => setCancelling(null)}
        onStale={refresh} onCancelled={(cancelled) => {
          client.setQueriesData<InfiniteData<LoyaltyVisitPage>>({ queryKey: visitsKey }, (data) => data && ({
            ...data,
            pages: data.pages.map((page) => ({ ...page, items: page.items.map((item) => item.visitId === cancelled.visitId ? cancelled : item) })),
          }));
          void client.invalidateQueries({ queryKey: summaryKey });
        }} />}
    </section>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-text-muted">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value.toLocaleString('ru-RU')}</dd>
    </div>
  );
}

function FlaggedGuests({ guests, onSelect }: { guests: LoyaltyFlaggedGuest[]; onSelect: (guestId: string) => void }) {
  return (
    <div className="border-t border-border-light pt-4 dark:border-border-dark">
      <h3 className="text-sm font-semibold">Стоит проверить</h3>
      <p className="text-sm text-text-muted">Это подсказка: такие гости по-прежнему получают штампы.</p>
      <ul className="mt-2 divide-y divide-border-light dark:divide-border-dark">
        {guests.map((guest) => (
          <li key={guest.guestId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
            <div className="min-w-0">
              <p className="font-medium">{guestName(guest.guestId)}</p>
              {guest.oftenAtLimit && <p>Снова сканировал QR до конца лимита, раз: {guest.repeatAttempts}</p>}
              {guest.printedQrOnly && <p>Только печатный QR, напитков: {guest.visits}</p>}
            </div>
            <Button variant="secondary" className="min-h-11 sm:min-h-9" aria-label={`Показать напитки: ${guestName(guest.guestId)}`}
              onClick={() => onSelect(guest.guestId)}>Показать напитки</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Visit({ visit, onGuest, onCancel }: {
  visit: LoyaltyVisit; onGuest?: (guestId: string) => void; onCancel: (visit: LoyaltyVisit) => void;
}) {
  const guest = guestName(visit.guestId);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 break-words font-medium">{drinkName(visit)}</span>
          {visit.cancellation ? <Badge variant="rejected">Штамп отменён</Badge>
            : visit.result === 'Stamp' ? <Badge>Штамп</Badge> : <Badge variant="approved">Выгода</Badge>}
        </div>
        <p className="text-text-muted">
          <time dateTime={visit.createdAtUtc}>{time(visit.createdAtUtc)}</time> · {visit.qr === 'Printed' ? 'печатный QR' : 'QR с телефона'}
        </p>
        {visit.repeatAttemptAtUtc && <p className="text-text-muted">Повторный скан до конца лимита: {time(visit.repeatAttemptAtUtc)}</p>}
        {visit.cancellation && <p className="break-words">Отменён {time(visit.cancellation.cancelledAtUtc)}. Причина: {visit.cancellation.reason}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {onGuest && <Button variant="ghost" className="-ml-4 min-h-11 sm:ml-0 sm:min-h-9" aria-label={`Показать только: ${guest}`} onClick={() => onGuest(visit.guestId)}>{guest}</Button>}
        {visit.canCancel && <Button variant="secondary" className="min-h-11 sm:min-h-9" aria-label={`Отменить штамп: ${drinkName(visit)}, ${time(visit.createdAtUtc)}`}
          onClick={() => onCancel(visit)}>Отменить штамп</Button>}
      </div>
    </li>
  );
}

function CancelStamp({ shopId, visit, onClose, onStale, onCancelled }: {
  shopId: string; visit: LoyaltyVisit; onClose: () => void; onStale: () => void; onCancelled: (visit: LoyaltyVisit) => void;
}) {
  const cancel = useMutation({
    mutationFn: async (reason: string) => {
      if (!reason) throw new Error('Напишите причину отмены.');
      if (reason.length > MAX_REASON) throw new Error(`Сократите причину до ${MAX_REASON} символов.`);
      return cancelLoyaltyStamp(shopId, visit.visitId, reason);
    },
    retry: false,
  });
  // The guest used the stamp, or it expired, while the journal was open.
  const spent = cancel.error instanceof ApiRequestError && cancel.error.status === 409;
  return (
    <ConfirmDialog
      isOpen
      title="Отменить штамп?"
      message={`${drinkName(visit)}, ${time(visit.createdAtUtc)}, ${guestName(visit.guestId)}. У гостя станет на один штамп меньше. Вернуть отменённый штамп нельзя, запись и причина останутся в журнале.`}
      withComment
      commentLabel="Причина отмены"
      variant="danger"
      confirmLabel="Отменить штамп"
      cancelLabel="Закрыть"
      error={spent ? 'Этот штамп уже потрачен или сгорел, отменить его нельзя.'
        : cancel.error ? getErrorMessage(cancel.error, 'Не удалось отменить штамп') : undefined}
      onCancel={() => { if (spent) onStale(); onClose(); }}
      onConfirm={async (comment) => {
        onCancelled(await cancel.mutateAsync(comment?.trim() ?? ''));
        onClose();
      }}
    />
  );
}
