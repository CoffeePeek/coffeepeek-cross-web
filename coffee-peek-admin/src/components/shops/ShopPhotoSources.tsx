import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { httpClient } from '../../api/core/httpClient';

import { LocalImportPreview } from './LocalImportPreview';

interface Receipt {
  assetId: string; source: 'yandex_maps'; batchId: string; position: number;
  expiresAtUtc: string; displayEligible: boolean; endedAtUtc: string | null; endReason: string | null;
}

export function ShopPhotoSources({shopId, active, children}: {shopId: string; active: boolean; children: ReactNode}) {
  const [filter, setFilter] = useState('all');
  const query = useQuery({queryKey: ['admin-shop-photo-imports', shopId], enabled: active, queryFn: async () => {
    const response = await httpClient.get<{items: Receipt[]}>(`/api/admin/shops/${encodeURIComponent(shopId)}/photo-imports`);
    if (!Array.isArray(response.data?.items) || response.data.items.some(r => !r || r.source !== 'yandex_maps' || !r.assetId || !r.batchId || typeof r.displayEligible !== 'boolean')) throw new Error('Invalid import receipts');
    return response.data.items;
  }});
  return <div className="space-y-4">
    <label>Источник фото <select value={filter} onChange={e => setFilter(e.target.value)}>
      <option value="all">Все источники</option><option value="gallery">Галерея кофейни</option><option value="yandex">Яндекс Карты</option>
    </select></label>
    <div hidden={filter === 'yandex'}>{children}</div>
    {filter !== 'gallery' && <section aria-label="Импорт из Яндекс Карт" className="space-y-2">
      <h3>Импорт из Яндекс Карт</h3>
      {active && <LocalImportPreview key={shopId} shopId={shopId} />}
      {query.isError && <p role="alert">Не удалось загрузить сведения об импорте. <button type="button" onClick={() => void query.refetch()}>Повторить</button></p>}
      {query.isPending && <p>Загружаем сведения об импорте…</p>}
      {query.isSuccess && !query.data.length && <p>Для этой кофейни нет импортированных фото.</p>}
      <ul className="space-y-2">{query.data?.map(r => <li key={r.batchId + ':' + r.assetId} className="rounded border p-2">
        <span className="rounded bg-muted px-2 py-1 text-xs">Яндекс Карты</span> · Фото №{r.position}
        <div>Партия: <code>{r.batchId}</code></div>
        <div>Фото: <code>{r.assetId}</code></div>
        <div>{r.endedAtUtc ? 'Архив' : r.displayEligible ? 'Допущено к показу' : 'Не допущено к показу'}</div>
      </li>)}</ul>
    </section>}
  </div>;
}
