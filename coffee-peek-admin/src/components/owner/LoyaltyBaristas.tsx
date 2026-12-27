import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiRequestError } from '../../api/core/types';
import { inviteBarista, readBaristas, removeBarista, type LoyaltyBarista } from '../../api/loyaltyBaristas';
import { getErrorMessage } from '../../utils/errors';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Input } from '../ui/Input';
import { LoadError } from '../ui/LoadError';

const inviteErrors: Record<string, string> = {
  USER_NOT_FOUND: 'Такого пользователя нет. Проверьте имя: бариста видит его в своём профиле CoffeePeek.',
  OWN_ACCOUNT: 'Это ваш аккаунт. Владелец показывает QR без приглашения.',
  TOO_MANY_BARISTAS: 'Больше 50 бариста добавить нельзя. Сначала уберите тех, кто уже не работает.',
  RATE_LIMITED: 'Слишком много попыток. Подождите минуту и повторите.',
};
const date = (value: string) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(new Date(value));
const nameOf = (barista: LoyaltyBarista) => barista.userName ?? 'Аккаунт недоступен';

export function LoyaltyBaristas({ shopId, accountId }: { shopId: string; accountId: string }) {
  const client = useQueryClient();
  const [userName, setUserName] = useState('');
  const [removing, setRemoving] = useState<LoyaltyBarista | null>(null);
  const queryKey = ['loyalty-baristas', accountId, shopId];
  const list = useQuery({ queryKey, queryFn: ({ signal }) => readBaristas(shopId, signal), staleTime: 0 });
  const invite = useMutation({
    mutationFn: (name: string) => inviteBarista(shopId, name),
    onSuccess: () => { setUserName(''); return client.invalidateQueries({ queryKey }); },
    retry: false,
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = userName.trim();
    if (name && !invite.isPending) invite.mutate(name);
  };
  const code = invite.error instanceof ApiRequestError ? invite.error.errorCode : undefined;

  return (
    <Card className="space-y-4 p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold">QR на телефоне бариста</h2>
        <p className="text-sm text-text-muted">
          Бариста показывает гостю QR, который меняется каждую минуту. Настройки, журнал и данные гостей он не видит.
        </p>
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
        <label className="min-w-0 flex-1 basis-56 space-y-1 text-sm font-medium">
          <span>Имя пользователя в CoffeePeek</span>
          <Input className="h-11 sm:h-9" value={userName} maxLength={31} autoCapitalize="none" autoComplete="off" spellCheck={false}
            aria-invalid={invite.isError} aria-describedby="barista-invite-result"
            onChange={(event) => { setUserName(event.target.value); invite.reset(); }} />
        </label>
        <Button type="submit" className="min-h-11 sm:min-h-9" loading={invite.isPending} disabled={!userName.trim()}>Пригласить</Button>
      </form>
      <div id="barista-invite-result" aria-live="polite" className="text-sm empty:hidden">
        {invite.isError && <p className="text-red-700 dark:text-red-300">{(code && inviteErrors[code]) ?? getErrorMessage(invite.error, 'Не удалось отправить приглашение')}</p>}
        {invite.isSuccess && <p>{invite.data.status === 'Active'
          ? `${nameOf(invite.data)} уже показывает QR этой кофейни.`
          : `Приглашение ждёт ${nameOf(invite.data)} в приложении CoffeePeek.`}</p>}
      </div>

      {list.data ? list.data.length > 0 && (
        <ul className="divide-y divide-border-light border-t border-border-light dark:divide-border-dark dark:border-border-dark">
          {list.data.map((barista) => (
            <li key={barista.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {barista.userName && barista.profilePath
                    ? <a className="min-w-0 break-words font-medium underline" href={`https://coffeepeek.by${barista.profilePath}`} target="_blank" rel="noreferrer">{barista.userName}</a>
                    : <span className="font-medium">{nameOf(barista)}</span>}
                  {barista.status === 'Active' ? <Badge variant="approved">Показывает QR</Badge>
                    : barista.status === 'Invited' ? <Badge>Ждёт ответа</Badge> : <Badge variant="rejected">Приглашение истекло</Badge>}
                </div>
                <p className="text-text-muted">{barista.status === 'Active' ? `Доступ с ${date(barista.sinceUtc)}`
                  : barista.status === 'Invited' && barista.expiresAtUtc ? `Можно принять до ${date(barista.expiresAtUtc)}` : 'Пригласите ещё раз, если доступ нужен.'}</p>
              </div>
              <Button variant="secondary" className="min-h-11 sm:min-h-9" aria-label={`Убрать: ${nameOf(barista)}`} onClick={() => setRemoving(barista)}>Убрать</Button>
            </li>
          ))}
        </ul>
      ) : list.isError
        ? <LoadError message={getErrorMessage(list.error, 'Не удалось загрузить список бариста')} onRetry={() => void list.refetch()} retrying={list.isFetching} />
        : <p role="status" className="text-sm text-text-muted">Загружаем список…</p>}

      {removing && <RemoveBarista key={removing.id} shopId={shopId} barista={removing} onClose={() => setRemoving(null)}
        onRemoved={(left) => { invite.reset(); client.setQueryData(queryKey, left); }} />}
    </Card>
  );
}

function RemoveBarista({ shopId, barista, onClose, onRemoved }: {
  shopId: string; barista: LoyaltyBarista; onClose: () => void; onRemoved: (left: LoyaltyBarista[]) => void;
}) {
  const remove = useMutation({ mutationFn: () => removeBarista(shopId, barista.id), retry: false });
  const active = barista.status === 'Active';
  return (
    <ConfirmDialog
      isOpen
      title={active ? 'Забрать доступ?' : 'Убрать приглашение?'}
      message={active
        ? `${nameOf(barista)} больше не сможет показывать QR. Код, который сейчас открыт на телефоне, тоже перестанет работать.`
        : `${nameOf(barista)} не сможет принять это приглашение.`}
      variant="danger"
      confirmLabel="Убрать"
      cancelLabel="Закрыть"
      error={remove.error ? getErrorMessage(remove.error, 'Не удалось убрать доступ') : undefined}
      onCancel={onClose}
      onConfirm={async () => { onRemoved(await remove.mutateAsync()); onClose(); }}
    />
  );
}
