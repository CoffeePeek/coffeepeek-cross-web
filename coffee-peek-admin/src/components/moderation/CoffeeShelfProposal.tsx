import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getShopChangeRequest, reviewShopChangeRequest, type ShopChangePayloadDto, type ShopChangeRequestDto } from '../../api/shopChangeRequests';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Textarea } from '../ui/Textarea';

type ShelfProposal = NonNullable<ShopChangePayloadDto['coffeeShelf']>;

export function CoffeeShelfProposal({ proposal }: { proposal?: ShelfProposal | null }) {
  if (!proposal?.items.length) return <p role="alert">В заявке нет изменений полки.</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">Точечные изменения наличия в этой кофейне. Остальные фасовки и онлайн-предложения не изменятся.</p>
      <ul className="divide-y divide-border-light dark:divide-border-dark" role="list">
        {proposal.items.map(item => (
          <li key={`${item.coffeeSlug}:${item.weightGrams}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span className="min-w-0 break-all"><strong>{item.coffeeSlug}</strong> · {item.weightGrams} г</span>
            <span className={item.isAvailable ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}>
              {item.isAvailable ? 'Добавить на полку' : 'Убрать с полки'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CoffeeShelfProposalReview({ initial, onUpdated }: {
  initial: ShopChangeRequestDto;
  onUpdated: (request: ShopChangeRequestDto) => void;
}) {
  const qc = useQueryClient();
  const controller = useRef<AbortController | null>(null);
  const [comment, setComment] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [action, setAction] = useState<'Approved' | 'Rejected' | null>(null);
  const [verifyStatus, setVerifyStatus] = useState(false);
  const [decisionError, setDecisionError] = useState('');
  const query = useQuery({
    queryKey: ['admin', 'shelf-proposal', initial.id],
    queryFn: ({ signal }) => getShopChangeRequest(initial.id, signal).then(({ data }) => data),
    initialData: initial,
    staleTime: 15_000,
    gcTime: 0,
    retry: false,
    refetchInterval: query => query.state.data?.isApplying ? 3_000 : false,
  });
  const request = query.data;
  const { isSuccess } = query;
  useEffect(() => {
    if (isSuccess) onUpdated(request);
  }, [isSuccess, onUpdated, request]);
  useEffect(() => () => controller.current?.abort(), []);
  const applying = request.status === 'Pending' && !!request.isApplying;
  const pending = request.status === 'Pending' && !applying;
  const busy = action !== null || verifyStatus || query.isFetching || query.isError;

  async function checkStatus() {
    setVerifyStatus(true);
    const fresh = await query.refetch();
    // An uncertain write must not trigger another write; require GET success and a fresh click.
    if (fresh.isSuccess) setVerifyStatus(false);
    return fresh.isSuccess;
  }

  async function decide(status: 'Approved' | 'Rejected') {
    if (busy || !pending || controller.current) return;
    if (status === 'Rejected' && !comment.trim()) {
      setDecisionError('Укажите причину отклонения.');
      return;
    }
    const current = new AbortController();
    controller.current = current;
    setAction(status);
    setDecisionError('');
    try {
      await reviewShopChangeRequest(request.id, status, comment.trim() || null, current.signal);
      if (current.signal.aborted) return;
      await checkStatus();
      void qc.invalidateQueries({ queryKey: ['admin', 'shop-change-requests'] });
    } catch (error) {
      if (current.signal.aborted) return;
      setDecisionError(error instanceof Error ? error.message : 'Не удалось подтвердить результат действия.');
      await checkStatus();
    } finally {
      if (!current.signal.aborted) {
        controller.current = null;
        setAction(null);
      }
    }
  }

  if (!pending && !applying) return null;
  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold">Решение по заявке</h2>
      {applying ? <p className="mt-2 text-sm text-text-muted" role="status">Изменения применяются. Статус обновится автоматически.</p> : (
        <>
          <label className="mt-3 block text-sm font-semibold">Комментарий модератора
            <Textarea value={comment} onChange={event => setComment(event.target.value)} maxLength={500}
              rows={3} placeholder="Обязателен при отклонении" className="mt-2" disabled={busy} />
          </label>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="success" disabled={busy || !request.payload.coffeeShelf?.items.length}
              loading={action === 'Approved'} onClick={() => setConfirm(true)}>Одобрить заявку</Button>
            <Button variant="danger" disabled={busy} loading={action === 'Rejected'} onClick={() => void decide('Rejected')}>Отклонить</Button>
          </div>
        </>
      )}
      {decisionError && <p className="mt-3 text-sm text-red-700 dark:text-red-300" role="alert">{decisionError}</p>}
      {query.isError && <div className="mt-3 text-sm">
        <p role="status">Статус не подтверждён. Сначала обновите его.</p>
        <Button type="button" variant="secondary" disabled={query.isFetching} onClick={() => void checkStatus()}>Обновить статус</Button>
      </div>}
      <ConfirmDialog isOpen={confirm} onCancel={() => setConfirm(false)} title="Одобрить изменения полки?"
        message="Заявка будет отправлена на применение. Наличие изменится только после подтверждения сервером."
        confirmLabel="Одобрить заявку" variant="success" onConfirm={async () => {
          await decide('Approved');
          setConfirm(false);
        }} />
    </Card>
  );
}
