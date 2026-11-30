import { useQuery } from '@tanstack/react-query';
import { getEditorialHistory } from '../../api/editorialCollections';
import { getErrorMessage } from '../../utils/errors';
import { Card } from '../ui/Card';
import { LoadError } from '../ui/LoadError';

const actions: Record<string, string> = {
  Created: 'Создан черновик',
  Saved: 'Сохранён черновик',
  DraftSaved: 'Сохранён черновик',
  Published: 'Опубликована версия',
  Hidden: 'Скрыта',
  Shown: 'Показана опубликованная версия',
};
export function EditorialHistory({ id, revision }: { id: string; revision: number }) {
  const query = useQuery({
    queryKey: ['editorial-history', id, revision],
    queryFn: ({ signal }) => getEditorialHistory(id, signal),
  });
  return (
    <Card className="space-y-3 p-5">
      <h2 className="font-display text-lg font-semibold">История изменений</h2>
      {query.isPending && (
        <p role="status" className="text-sm">
          Загрузка истории…
        </p>
      )}
      {query.isError && (
        <LoadError
          message={getErrorMessage(query.error, 'Не удалось получить историю')}
          onRetry={() => void query.refetch()}
        />
      )}
      <ol className="max-h-96 space-y-3 overflow-y-auto">
        {query.data?.map((entry) => (
          <li key={entry.id} className="border-l-2 border-primary/40 pl-3 text-sm">
            <p className="font-medium">{actions[entry.action] || entry.action}</p>
            <p className="text-text-muted dark:text-stone-400">
              {new Date(entry.createdAtUtc).toLocaleString('ru-RU')} ·{' '}
              {entry.actorName || `Сотрудник ${entry.actorId.slice(0, 8)}`} · ревизия {entry.revision}
            </p>
            {entry.toRevisionId && (
              <p className="text-xs text-text-muted dark:text-stone-400">Версия {entry.toRevisionId.slice(0, 8)}</p>
            )}
          </li>
        ))}
      </ol>
      {query.data?.length === 0 && <p className="text-sm text-text-muted dark:text-stone-400">Изменений пока нет.</p>}
    </Card>
  );
}
