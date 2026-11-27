import { useRef, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { acquisition, acquisitionError, type AcquisitionOptions, type Campaign, type CreateLink, type Publisher } from '../../api/acquisition';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { NativeSelect } from '../ui/NativeSelect';

const name = z.string().trim().min(1, 'Введите название').max(120, 'Не более 120 символов');
const code = z.string().regex(/^[a-z][a-z0-9_]{0,63}$/, 'Латиница в нижнем регистре, цифры и подчёркивание');
const publisherSchema = z.object({ name, source: code, profileUrl: z.union([z.literal(''), z.url().refine(value => { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash; }, 'Нужна HTTPS-ссылка без параметров')]) });
const campaignSchema = z.object({ name, code });
const linkSchema = z.object({
  title: name, source: code, medium: z.string().min(1), placement: code,
  kind: z.enum(['home', 'catalog', 'entity', 'check_in']), catalog: z.enum(['shops', 'roasters', 'coffees']),
  entityType: z.enum(['coffee_shop', 'roaster', 'coffee', 'user']), slug: z.string(), checkInId: z.string(),
  publisherAccountId: z.string(), campaignId: z.string(), expires: z.string(),
}).superRefine((value, ctx) => {
  if (value.kind === 'entity' && (!value.slug.trim() || /[/?#\\\s]/.test(value.slug))) ctx.addIssue({ code: 'custom', path: ['slug'], message: 'Введите публичный slug, без полного URL' });
  if (value.kind === 'check_in' && !z.uuid().safeParse(value.checkInId).success) ctx.addIssue({ code: 'custom', path: ['checkInId'], message: 'Введите UUID публичного чекина' });
  if (value.expires && (!Number.isFinite(Date.parse(value.expires)) || Date.parse(value.expires) <= Date.now())) ctx.addIssue({ code: 'custom', path: ['expires'], message: 'Дата окончания должна быть в будущем' });
});
export type LinkFields = z.infer<typeof linkSchema>;
export function linkPayload(value: LinkFields): CreateLink {
  const destination = value.kind === 'home' ? { kind: 'home' as const } : value.kind === 'catalog' ? { kind: 'catalog' as const, catalog: value.catalog }
    : value.kind === 'entity' ? { kind: 'entity' as const, entityType: value.entityType, slug: value.slug.trim() } : { kind: 'check_in' as const, id: value.checkInId };
  return { title: value.title, source: value.source, medium: value.medium, placement: value.placement, destination,
    ...(value.publisherAccountId ? { publisherAccountId: value.publisherAccountId } : {}), ...(value.campaignId ? { campaignId: value.campaignId } : {}),
    ...(value.expires ? { expiresAtUtc: new Date(value.expires).toISOString() } : {}) };
}
/** Identical retries retain a key; edited payloads start a different operation. */
function useOperationKey() {
  const saved = useRef<{ json: string; key: string } | null>(null);
  const key = (body: unknown) => {
    const json = JSON.stringify(body);
    if (saved.current?.json !== json) saved.current = { json, key: crypto.randomUUID() };
    return saved.current!.key;
  };
  return { key, reset: () => { saved.current = null; } };
}
function Errors({ message }: { message?: string }) { return message ? <p role="alert" className="text-sm text-red-700 dark:text-red-300">{message}</p> : null; }
function Field({ label, children, error }: { label: string; children: ReactNode; error?: string }) {
  return <label className="grid gap-1.5 text-sm"><span className="font-medium">{label}</span>{children}<Errors message={error} /></label>;
}
export function PublisherForm({ options, onSaved }: { options: AcquisitionOptions; onSaved: () => void }) {
  const key = useOperationKey();
  const form = useForm<z.infer<typeof publisherSchema>>({ resolver: zodResolver(publisherSchema), defaultValues: { name: '', source: options.sources[0]?.code ?? '', profileUrl: '' } });
  const mutation = useMutation({ mutationFn: (value: z.infer<typeof publisherSchema>) => { const body = { name: value.name, source: value.source, ...(value.profileUrl ? { profileUrl: value.profileUrl } : {}) }; return acquisition.createPublisher(body, key.key(body)); }, onSuccess: () => { key.reset(); form.reset(); onSaved(); } });
  return <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(value => mutation.mutate(value))}>
    <Field label="Название профиля" error={form.formState.errors.name?.message}><Input {...form.register('name')} placeholder="CoffeePeek в Instagram" /></Field>
    <Field label="Источник"><NativeSelect aria-label="Источник" {...form.register('source')}>{options.sources.map(item => <option key={item.code}>{item.code}</option>)}</NativeSelect></Field>
    <Field label="Ссылка на профиль (необязательно)" error={form.formState.errors.profileUrl?.message}><Input {...form.register('profileUrl')} type="url" placeholder="https://www.instagram.com/coffeepeek/" /></Field>
    <div className="self-end"><Button type="submit" loading={mutation.isPending}>Добавить профиль</Button></div>
    <Errors message={mutation.isError ? acquisitionError(mutation.error) : undefined} />
  </form>;
}
export function CampaignForm({ onSaved }: { onSaved: () => void }) {
  const key = useOperationKey();
  const form = useForm<z.infer<typeof campaignSchema>>({ resolver: zodResolver(campaignSchema), defaultValues: { name: '', code: '' } });
  const mutation = useMutation({ mutationFn: (value: z.infer<typeof campaignSchema>) => acquisition.createCampaign(value, key.key(value)), onSuccess: () => { key.reset(); form.reset(); onSaved(); } });
  return <form className="grid gap-4 sm:grid-cols-3" onSubmit={form.handleSubmit(value => mutation.mutate(value))}>
    <Field label="Название кампании" error={form.formState.errors.name?.message}><Input {...form.register('name')} placeholder="Зимний запуск" /></Field>
    <Field label="Код кампании" error={form.formState.errors.code?.message}><Input {...form.register('code')} placeholder="winter_launch" /></Field>
    <Button type="submit" className="self-end" loading={mutation.isPending}>Добавить кампанию</Button>
    <Errors message={mutation.isError ? acquisitionError(mutation.error) : undefined} />
  </form>;
}
export function LinkForm({ options, publishers, campaigns, onSaved }: { options: AcquisitionOptions; publishers: Publisher[]; campaigns: Campaign[]; onSaved: () => void }) {
  const key = useOperationKey();
  const form = useForm<LinkFields>({ resolver: zodResolver(linkSchema), defaultValues: { title: '', source: options.sources[0]?.code ?? '', medium: options.sources[0]?.allowedMedia[0] ?? '', placement: options.placements[0] ?? '', kind: 'home', catalog: 'shops', entityType: 'coffee_shop', slug: '', checkInId: '', publisherAccountId: '', campaignId: '', expires: '' } });
  const source = form.watch('source'); const kind = form.watch('kind');
  const mutation = useMutation({ mutationFn: (value: LinkFields) => { const body = linkPayload(value); return acquisition.createLink(body, key.key(body)); }, onSuccess: () => { key.reset(); form.reset(); onSaved(); } });
  const media = options.sources.find(item => item.code === source)?.allowedMedia ?? [];
  return <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={form.handleSubmit(value => mutation.mutate(value))}>
    <Field label="Название ссылки" error={form.formState.errors.title?.message}><Input {...form.register('title')} placeholder="Instagram · ссылка в профиле" /></Field>
    <Field label="Источник"><NativeSelect aria-label="Источник" {...form.register('source', { onChange: () => { form.setValue('publisherAccountId', ''); form.setValue('medium', options.sources.find(item => item.code === form.getValues('source'))?.allowedMedia[0] ?? ''); } })}>{options.sources.map(item => <option key={item.code}>{item.code}</option>)}</NativeSelect></Field>
    <Field label="Тип трафика"><NativeSelect aria-label="Тип трафика" {...form.register('medium')}>{media.map(item => <option key={item}>{item}</option>)}</NativeSelect></Field>
    <Field label="Место размещения"><NativeSelect aria-label="Место размещения" {...form.register('placement')}>{options.placements.map(item => <option key={item}>{item}</option>)}</NativeSelect></Field>
    <Field label="Профиль источника"><NativeSelect aria-label="Профиль источника" {...form.register('publisherAccountId')}><option value="">Без профиля</option>{publishers.filter(item => item.source === source && item.state === 'active').map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></Field>
    <Field label="Кампания"><NativeSelect aria-label="Кампания" {...form.register('campaignId')}><option value="">Без кампании</option>{campaigns.filter(item => item.state === 'active').map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</NativeSelect></Field>
    <Field label="Куда ведёт ссылка"><NativeSelect aria-label="Куда ведёт ссылка" {...form.register('kind')}><option value="home">Главная</option><option value="catalog">Каталог</option><option value="entity">Публичная карточка</option><option value="check_in">Публичный чекин</option></NativeSelect></Field>
    {kind === 'catalog' && <Field label="Каталог"><NativeSelect aria-label="Каталог" {...form.register('catalog')}><option value="shops">Кофейни</option><option value="roasters">Обжарщики</option><option value="coffees">Кофе</option></NativeSelect></Field>}
    {kind === 'entity' && <><Field label="Тип карточки"><NativeSelect aria-label="Тип карточки" {...form.register('entityType')}><option value="coffee_shop">Кофейня</option><option value="roaster">Обжарщик</option><option value="coffee">Кофе</option><option value="user">Профиль пользователя</option></NativeSelect></Field><Field label="Публичный slug" error={form.formState.errors.slug?.message}><Input {...form.register('slug')} /></Field></>}
    {kind === 'check_in' && <Field label="ID публичного чекина" error={form.formState.errors.checkInId?.message}><Input {...form.register('checkInId')} /></Field>}
    <Field label="Действует до (необязательно, местное время)" error={form.formState.errors.expires?.message}><Input type="datetime-local" {...form.register('expires')} /></Field>
    <div className="self-end"><Button type="submit" loading={mutation.isPending}>Создать ссылку</Button></div>
    <Errors message={mutation.isError ? acquisitionError(mutation.error) : undefined} />
  </form>;
}
