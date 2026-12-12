import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Copy } from "../sf/icons";
import { Link as LinkIcon, Pencil, Plus } from "../sf/icons";
import { acquisition, acquisitionError, type AcquisitionLink, type Campaign, type Publisher } from '../api/acquisition';
import { CampaignForm, LinkForm, PublisherForm } from '../components/acquisition/AcquisitionForms';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { NativeSelect } from '../components/ui/NativeSelect';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/Dialog';
import { useToast } from '../contexts/ToastContext';

type Tab = 'links' | 'publishers' | 'campaigns';
type RecordItem = AcquisitionLink | Publisher | Campaign;
const labels = { links: 'Ссылки', publishers: 'Профили источников', campaigns: 'Кампании' };
const states: Record<string, string> = { active: 'Активна', archived: 'В архиве', revoked: 'Отозвана' };
const editSchema = z.object({ name: z.string().trim().min(1, 'Введите название').max(120, 'Не более 120 символов') });

function EditName({ item, onSave, onClose, error, pending }: { item: RecordItem; onSave: (name: string) => void; onClose: () => void; error?: string; pending: boolean }) {
  const form = useForm<z.infer<typeof editSchema>>({ resolver: zodResolver(editSchema), defaultValues: { name: 'title' in item ? item.title : item.name } });
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}><DialogContent>
    <DialogHeader><DialogTitle>Изменить название</DialogTitle></DialogHeader>
    <form className="grid gap-4" onSubmit={form.handleSubmit(value => onSave(value.name))}>
      <label className="grid gap-2 text-sm">Название<Input autoFocus {...form.register('name')} /></label>
      {form.formState.errors.name && <p role="alert">{form.formState.errors.name.message}</p>}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose} disabled={pending}>Отмена</Button><Button type="submit" loading={pending}>Сохранить</Button></div>
    </form>
  </DialogContent></Dialog>;
}
async function activeReferences<T extends Publisher | Campaign>(fetch: (params: Record<string, unknown>, signal?: AbortSignal) => Promise<{ items: T[]; totalPages: number }>, signal?: AbortSignal): Promise<T[]> {
  const first = await fetch({ state: 'active', page: 1, pageSize: 100 }, signal);
  const result = [...first.items];
  const maxPages = Math.min(first.totalPages, 25);
  for (let page = 2; page <= maxPages; page++) result.push(...(await fetch({ state: 'active', page, pageSize: 100 }, signal)).items);
  return result;
}

export default function AcquisitionPage() {
  const [tab, setTab] = useState<Tab>('links');
  const [page, setPage] = useState(1);
  const [source, setSource] = useState('');
  const [state, setState] = useState('active');
  const [create, setCreate] = useState(false);
  const [editing, setEditing] = useState<RecordItem | null>(null);
  const [revoking, setRevoking] = useState<AcquisitionLink | null>(null);
  const { showToast } = useToast();
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['acquisition'] });
  const options = useQuery({ queryKey: ['acquisition', 'options'], queryFn: ({ signal }) => acquisition.options(signal), retry: false });
  const params = { page, pageSize: 25, ...(source && tab !== 'campaigns' ? { source } : {}), ...(state ? { state } : {}) };
  const list = useQuery({
    queryKey: ['acquisition', tab, params], retry: false,
    queryFn: async ({ signal }) => tab === 'links' ? acquisition.links(params, signal) : tab === 'publishers' ? acquisition.publishers(params, signal) : acquisition.campaigns(params, signal),
  });
  const publishers = useQuery({ queryKey: ['acquisition', 'active-publishers'], queryFn: ({ signal }) => activeReferences(acquisition.publishers, signal), enabled: tab === 'links' && create, retry: false });
  const campaigns = useQuery({ queryKey: ['acquisition', 'active-campaigns'], queryFn: ({ signal }) => activeReferences(acquisition.campaigns, signal), enabled: tab === 'links' && create, retry: false });
  const patch = useMutation({
    mutationFn: async ({ item, body }: { item: RecordItem; body: { name?: string; state?: string; trackingEnabled?: boolean } }) => {
      if ('title' in item) return acquisition.patchLink(item, { ...(body.name ? { title: body.name } : {}), ...(body.state ? { state: body.state as AcquisitionLink['state'] } : {}), ...(body.trackingEnabled !== undefined ? { trackingEnabled: body.trackingEnabled } : {}) });
      if ('source' in item) return acquisition.patchPublisher(item, { ...(body.name ? { name: body.name } : {}), ...(body.state ? { state: body.state as Publisher['state'] } : {}) });
      return acquisition.patchCampaign(item, { ...(body.name ? { name: body.name } : {}), ...(body.state ? { state: body.state as Campaign['state'] } : {}) });
    },
    retry: false,
    onSuccess: () => { setEditing(null); setRevoking(null); void refresh(); showToast('Изменения сохранены', 'success'); },
    onError: () => { void refresh(); },
  });
  const saved = () => { void refresh(); showToast('Сохранено', 'success'); };
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); showToast('Ссылка скопирована', 'success'); }
    catch { showToast('Не удалось скопировать. Выделите ссылку и скопируйте вручную.', 'error'); }
  };
  const changeTab = (value: Tab) => { setTab(value); setPage(1); setCreate(false); setState('active'); patch.reset(); };
  return <div className="mx-auto grid w-full min-w-0 max-w-7xl grid-cols-1 gap-6">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="font-display text-2xl font-semibold">Источники и ссылки</h1><p className="mt-2 max-w-2xl text-sm text-text-muted dark:text-stone-400">Создавайте отдельную ссылку для каждого профиля, публикации и QR-кода. Это позволит различать размещения и рекомендации пользователей.</p></div>
      <Button onClick={() => setCreate(value => !value)} disabled={!options.data}><Plus className="h-4 w-4" />{create ? 'Скрыть форму' : tab === 'links' ? 'Создать ссылку' : tab === 'publishers' ? 'Добавить профиль' : 'Добавить кампанию'}</Button>
    </header>
    <nav className="flex flex-wrap gap-2" aria-label="Управление источниками">{(Object.keys(labels) as Tab[]).map(value => <Button key={value} variant={tab === value ? 'primary' : 'secondary'} aria-current={tab === value ? 'page' : undefined} onClick={() => changeTab(value)}>{labels[value]}</Button>)}</nav>
    {options.isError && <Card className="p-4"><p role="alert">Не удалось загрузить настройки ссылок.</p><Button variant="secondary" onClick={() => void options.refetch()}>Повторить</Button></Card>}
    {create && options.data && <Card className="p-5 sm:p-6"><h2 className="mb-5 font-display text-lg font-semibold">{tab === 'links' ? 'Новое размещение' : tab === 'publishers' ? 'Новый профиль источника' : 'Новая кампания'}</h2>
      {tab === 'publishers' ? <PublisherForm options={options.data} onSaved={saved} /> : tab === 'campaigns' ? <CampaignForm onSaved={saved} /> : publishers.isSuccess && campaigns.isSuccess ? <LinkForm options={options.data} publishers={publishers.data} campaigns={campaigns.data} onSaved={saved} /> : publishers.isError || campaigns.isError ? <div role="alert"><p>Не удалось загрузить профили или кампании.</p><Button variant="secondary" onClick={() => { void publishers.refetch(); void campaigns.refetch(); }}>Повторить</Button></div> : <p role="status">Загружаем профили и кампании…</p>}
    </Card>}
    <div className="flex flex-wrap items-end gap-3">
      {tab !== 'campaigns' && <label className="grid gap-1 text-sm">Источник<NativeSelect value={source} onChange={event => { setSource(event.target.value); setPage(1); }}><option value="">Все источники</option>{options.data?.sources.map(item => <option key={item.code}>{item.code}</option>)}{tab === 'links' && <option value="coffeepeek_user">Рекомендации пользователей</option>}</NativeSelect></label>}
      <label className="grid gap-1 text-sm">Состояние<NativeSelect value={state} onChange={event => { setState(event.target.value); setPage(1); }}><option value="">Все</option><option value="active">Активные</option><option value="archived">В архиве</option>{tab === 'links' && <option value="revoked">Отозванные</option>}</NativeSelect></label>
      <Button variant="secondary" loading={list.isFetching} onClick={() => void refresh()}>Обновить</Button>
    </div>
    {patch.isError && !editing && !revoking && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{acquisitionError(patch.error)}</p>}
    {list.isError ? <Card className="p-6"><p role="alert">Не удалось загрузить список.</p><Button className="mt-3" variant="secondary" onClick={() => void list.refetch()}>Повторить</Button></Card> : list.isPending ? <p role="status">Загружаем…</p> : <Card className="overflow-hidden">
      {!list.data?.items.length ? <div className="p-8 text-center"><LinkIcon className="mx-auto mb-3 h-7 w-7 text-text-muted" /><p>По этим фильтрам пока ничего нет.</p><p className="mt-2 text-sm text-text-muted">Измените фильтры или добавьте первую запись.</p></div> : <ul className="divide-y divide-border-light dark:divide-border-dark">{list.data.items.map(item => <li key={item.id} className="grid gap-4 p-5 sm:grid-cols-[1fr_auto]">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{'title' in item ? item.title : item.name}</h2><span className="rounded border border-border-light px-2 py-0.5 text-xs dark:border-border-dark">{states[item.state]}</span>{'kind' in item && item.kind === 'user_share' && <span className="text-xs text-text-muted">Рекомендация пользователя</span>}</div>
          {'publicUrl' in item ? <><p className="mt-2 break-all font-mono text-sm select-all">{item.publicUrl}</p><p className="mt-2 break-words text-sm text-text-muted dark:text-stone-400">{item.sourceSnapshot.source} · {item.sourceSnapshot.medium} · {item.sourceSnapshot.placement || 'Без размещения'}</p><p className="mt-1 break-all text-sm">Ведёт на {item.canonicalPath}</p>{item.expiresAtUtc && <p className="mt-1 text-sm text-text-muted">До {new Date(item.expiresAtUtc).toLocaleString()}</p>}</> : 'source' in item ? <p className="mt-2 break-all text-sm text-text-muted">{item.source}{item.profileUrl ? ` · ${item.profileUrl}` : ''}</p> : <p className="mt-2 font-mono text-sm text-text-muted">{item.code}</p>}
        </div>
        <div className="flex flex-wrap content-start items-start gap-2 sm:max-w-xs sm:justify-end">
          {'publicUrl' in item && <Button size="sm" variant="secondary" onClick={() => void copy(item.publicUrl)}><Copy className="h-3.5 w-3.5" />Копировать</Button>}
          <Button size="sm" variant="secondary" disabled={patch.isPending || item.state === 'revoked'} aria-label="Изменить название" onClick={() => { patch.reset(); setEditing(item); }}><Pencil className="h-3.5 w-3.5" /></Button>
          {'trackingEnabled' in item && <Button size="sm" variant="secondary" disabled={patch.isPending || item.state === 'revoked'} onClick={() => patch.mutate({ item, body: { trackingEnabled: !item.trackingEnabled } })}>{item.trackingEnabled ? 'Выключить сбор' : 'Включить сбор'}</Button>}
          {item.state !== 'revoked' && <Button size="sm" variant="secondary" disabled={patch.isPending} onClick={() => patch.mutate({ item, body: { state: item.state === 'active' ? 'archived' : 'active' } })}>{item.state === 'active' ? 'В архив' : 'Восстановить'}</Button>}
          {'publicUrl' in item && item.state !== 'revoked' && <Button size="sm" variant="ghost" disabled={patch.isPending} onClick={() => { patch.reset(); setRevoking(item); }}>Отозвать ссылку</Button>}
        </div>
      </li>)}</ul>}
    </Card>}
    {list.data && <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><span>Всего: {list.data.totalItems} · Страница {page} из {Math.max(1, list.data.totalPages)}</span><div className="flex gap-2"><Button variant="secondary" disabled={page <= 1 || list.isFetching} onClick={() => setPage(value => value - 1)}>Назад</Button><Button variant="secondary" disabled={page >= list.data.totalPages || list.isFetching} onClick={() => setPage(value => value + 1)}>Далее</Button></div></div>}
    {options.data && !options.data.reporting.linkStatsEnabled && <p className="text-sm text-text-muted dark:text-stone-400">Сводная статистика ссылок пока недоступна. После включения сбора события переходов поступают в PostHog.</p>}
    {editing && <EditName item={editing} onClose={() => setEditing(null)} onSave={name => patch.mutate({ item: editing, body: { name } })} pending={patch.isPending} error={patch.isError ? acquisitionError(patch.error) : undefined} />}
    <ConfirmDialog isOpen={!!revoking} title="Отозвать ссылку?" message="Ссылка перестанет открываться. Восстановить её будет нельзя; для размещения потребуется новая ссылка." confirmLabel="Отозвать ссылку" variant="danger" error={patch.isError ? acquisitionError(patch.error) : undefined} onCancel={() => setRevoking(null)} onConfirm={() => { if (revoking) return patch.mutateAsync({ item: revoking, body: { state: 'revoked' } }).then(() => undefined).catch(() => undefined); }} />
  </div>;
}
