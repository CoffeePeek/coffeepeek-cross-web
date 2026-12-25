import { Link } from 'react-router-dom';
import { ownerSectionPath } from '../components/owner/OwnerWorkspace';
import { ownerMenuKey, readOwnerMenu } from '../api/ownerCatalogMenu';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import type { PublishedShop } from '../api/admin/shops';
import {
  bindLoyaltyShop, changeLoyaltyStatus, readLoyaltySetup, saveLoyaltyDraft,
  type LoyaltyDrink, type LoyaltyProgram, type LoyaltyRules, type LoyaltySetup,
} from '../api/loyalty';
import { ApiRequestError } from '../api/core/types';
import { useUser } from '../contexts/UserContext';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { LoadError } from '../components/ui/LoadError';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { getErrorMessage } from '../utils/errors';

const positiveInteger = z.number().int().min(1).max(2147483647);
const schema = z.object({
  name: z.string().trim().min(1, 'Введите название').max(200, 'Не больше 200 символов'),
  threshold: positiveInteger,
  eligibleDrinkIds: z.array(z.string()).min(1, 'Выберите хотя бы один напиток').max(200),
  rewardDrinkIds: z.array(z.string()).min(1, 'Выберите хотя бы один напиток').max(200),
  discountedAccrual: z.boolean(),
  rewardValidityDays: positiveInteger,
});
type FormValues = z.infer<typeof schema>;

const labels = {
  Draft: 'Черновик', Active: 'Опубликована', Paused: 'На паузе', Closing: 'Закрывается', Closed: 'Закрыта',
} as const;

function sameIds(a: string[], b: string[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function hasUnpublishedRules(program: LoyaltyProgram) {
  const { draft, publishedRule } = program;
  return !publishedRule || program.name !== draft.name || publishedRule.threshold !== draft.threshold ||
    publishedRule.discountedAccrual !== draft.discountedAccrual || publishedRule.rewardValidityDays !== draft.rewardValidityDays ||
    !sameIds(publishedRule.pointIds, draft.pointIds) || !sameIds(publishedRule.eligibleDrinkIds, draft.eligibleDrinkIds) ||
    !sameIds(publishedRule.rewardDrinkIds, draft.rewardDrinkIds);
}

export function OwnerShopLoyaltyPanel({ shop, onDirtyChange }: {
  shop: PublishedShop;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { user } = useUser();
  if (!shop.publicSlug || shop.isHidden || shop.status !== 'Active') {
    return <Card className="p-5">Программа доступна только для открытой кофейни с опубликованной карточкой.</Card>;
  }
  return user ? <ShopLoyalty key={user.id} shop={shop} accountId={user.id} onDirtyChange={onDirtyChange} /> : null;
}

function ShopLoyalty({ shop, accountId, onDirtyChange }: { shop: PublishedShop; accountId: string; onDirtyChange: (dirty: boolean) => void }) {
  const client = useQueryClient();
  const key = ['loyalty-setup', accountId, shop.id] as const;
  const setup = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => readLoyaltySetup(shop.id, signal),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
  const menu = useQuery({
    queryKey: ownerMenuKey(accountId, shop.id),
    queryFn: ({ signal }) => readOwnerMenu(shop.id, signal),
    staleTime: Infinity,
    retry: false,
  });

  if (setup.isError) return <LoadError message={getErrorMessage(setup.error, 'Не удалось загрузить программу')} onRetry={() => void setup.refetch()} retrying={setup.isFetching} />;
  if (setup.data?.blocked) return <Card className="p-5">{setup.data.blocked}</Card>;
  if (menu.isError) return <LoadError message={getErrorMessage(menu.error, 'Не удалось загрузить меню')} onRetry={() => void menu.refetch()} retrying={menu.isFetching} />;
  if (!setup.data || !menu.data) return <p role="status">Загружаем программу и меню…</p>;
  if (menu.data.missingLoyaltyDrinkIds) return <Card className="p-5">
    Некоторые напитки не связаны с каталогом. Обновите меню, прежде чем публиковать программу.
  </Card>;
  if (!menu.data.loyaltyDrinks.length) {
    return <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
      <p className="text-sm text-text-muted">В меню пока нет доступных напитков.</p>
      <Button asChild><Link to={ownerSectionPath(shop.id, 'menu')}>Добавить напитки</Link></Button>
    </Card>;
  }

  return <LoyaltyEditor
    key={`${setup.data.program?.programId ?? 'new'}:${setup.data.program?.revision ?? 0}`}
    shop={shop}
    onDirtyChange={onDirtyChange}
    setup={setup.data}
    drinks={menu.data.loyaltyDrinks}
    changeSetup={(value) => client.setQueryData(key, value)}
    reload={() => void setup.refetch()}
    reloading={setup.isFetching}
  />;
}

function LoyaltyEditor({ shop, setup, drinks, changeSetup, reload, reloading, onDirtyChange }: {
  shop: PublishedShop;
  setup: LoyaltySetup;
  drinks: LoyaltyDrink[];
  changeSetup: (value: LoyaltySetup) => void;
  reload: () => void;
  reloading: boolean;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { program } = setup;
  const [dialog, setDialog] = useState<'publish' | 'resume' | null>(null);
  const attempts = useRef(new Map<string, { fingerprint: string; id: string }>());
  const requestId = (operation: string, value: unknown) => {
    const fingerprint = JSON.stringify(value);
    const previous = attempts.current.get(operation);
    if (previous?.fingerprint === fingerprint) return previous.id;
    const id = crypto.randomUUID();
    attempts.current.set(operation, { fingerprint, id });
    return id;
  };

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: program?.draft ?? {
      name: '', threshold: 6, eligibleDrinkIds: [], rewardDrinkIds: [],
      discountedAccrual: false, rewardValidityDays: 90,
    },
  });
  const { isDirty } = form.formState;
  useEffect(() => {
    onDirtyChange(isDirty);
    return () => onDirtyChange(false);
  }, [isDirty, onDirtyChange]);
  const eligible = form.watch('eligibleDrinkIds');
  const rewards = form.watch('rewardDrinkIds');
  const validIds = new Set(drinks.map((drink) => drink.id));
  const hasMissingDrinks = [...eligible, ...rewards].some((id) => !validIds.has(id));
  const save = useMutation({
    mutationFn: async (values: FormValues) => {
      const business = setup.business ?? await bindLoyaltyShop(shop.id, shop.name, requestId('bind', shop.id));
      if (business.shopIds.length !== 1 || business.shopIds[0] !== shop.id || business.pointIds.length !== 1) {
        throw new Error('Сервер вернул другую точку. Изменения не сохранены.');
      }
      if (!setup.business) changeSetup({ business, program });
      const rules: LoyaltyRules = { ...values, pointIds: business.pointIds };
      const next = await saveLoyaltyDraft(business.businessId, rules, requestId('save', [program?.programId, program?.revision, rules]), program);
      return { business, program: next };
    },
    onSuccess: changeSetup,
  });
  const activate = useMutation({
    mutationFn: (action: 'publish' | 'resume') => {
      if (!program) throw new Error('Сначала сохраните черновик.');
      return changeLoyaltyStatus(program, action, requestId(action, program.revision));
    },
    onSuccess: (next) => changeSetup({ ...setup, program: next }),
  });
  const error = save.error ?? activate.error;
  const conflict = error instanceof ApiRequestError && error.status === 409;
  const busy = save.isPending || activate.isPending || reloading;
  const canPublish = Boolean(program && hasUnpublishedRules(program) && !form.formState.isDirty && !hasMissingDrinks);
  const canResume = program?.status === 'Paused';

  return (
    <Card className="p-5 sm:p-6">
      <p className="text-sm font-semibold">Статус: {program ? labels[program.status] : 'Не подключена'}</p>
      <p className="mt-1 text-sm text-text-muted">
        {program?.publishedRule ? 'Новые условия не вступят в силу, пока вы их не опубликуете.' : 'Гости увидят программу только после публикации.'}
      </p>
      <form className="mt-5 space-y-5" onSubmit={form.handleSubmit(async (values) => {
        if (hasMissingDrinks || busy) return;
        try { await save.mutateAsync(values); } catch { /* The mutation error is shown below. */ }
      })}>
        <fieldset disabled={busy} className="space-y-4">
          <label className="block text-sm font-medium">Название программы
            <Input className="mt-1" maxLength={200} required {...form.register('name')} />
          </label>
          {form.formState.errors.name && <p role="alert" className="text-sm text-red-600">{form.formState.errors.name.message}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium">Штампов до награды
              <Input className="mt-1" type="number" min={1} max={2147483647} step={1} required {...form.register('threshold', { valueAsNumber: true })} />
            </label>
            <label className="block text-sm font-medium">Срок действия награды, дней
              <Input className="mt-1" type="number" min={1} max={2147483647} step={1} required {...form.register('rewardValidityDays', { valueAsNumber: true })} />
            </label>
          </div>
          <DrinkChoices title="За какие напитки начислять штампы" drinks={drinks} selected={eligible}
            error={form.formState.errors.eligibleDrinkIds?.message}
            onChange={(ids) => form.setValue('eligibleDrinkIds', ids, { shouldDirty: true, shouldValidate: true })} />
          <DrinkChoices title="Какие напитки выдавать в награду" drinks={drinks} selected={rewards}
            error={form.formState.errors.rewardDrinkIds?.message}
            onChange={(ids) => form.setValue('rewardDrinkIds', ids, { shouldDirty: true, shouldValidate: true })} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...form.register('discountedAccrual')} /> Начислять штампы за напитки со скидкой</label>
        </fieldset>
        {error && !dialog && <p role="alert" className="text-sm text-red-600">{conflict
          ? 'Данные изменились. Обновите программу перед повторным сохранением.'
          : getErrorMessage(error, 'Не удалось выполнить действие')}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="secondary" loading={save.isPending} disabled={busy || hasMissingDrinks || conflict || Boolean(program && !form.formState.isDirty)}>Сохранить черновик</Button>
          {canPublish && <Button disabled={busy || conflict} onClick={() => { activate.reset(); setDialog('publish'); }}>Опубликовать</Button>}
          {canResume && <Button variant="secondary" disabled={busy || conflict} onClick={() => { activate.reset(); setDialog('resume'); }}>Возобновить</Button>}
          {conflict && <Button variant="secondary" loading={reloading} onClick={() => { save.reset(); activate.reset(); reload(); }}>Обновить программу</Button>}
        </div>
      </form>
      <ConfirmDialog
        isOpen={dialog !== null}
        title={dialog === 'resume' ? 'Возобновить программу?' : 'Опубликовать программу?'}
        message={dialog === 'resume' ? `Ранее опубликованные условия снова будут действовать в «${shop.name}».`
          : `Сохранённые условия будут опубликованы для «${shop.name}».`}
        confirmLabel={dialog === 'resume' ? 'Возобновить' : 'Опубликовать'}
        error={activate.error ? getErrorMessage(activate.error, 'Не удалось изменить статус') : undefined}
        onCancel={() => { setDialog(null); }}
        onConfirm={async () => {
          if (!dialog) return;
          try {
            await activate.mutateAsync(dialog);
            setDialog(null);
          } catch { /* Keep the confirmation open so the error is visible. */ }
        }}
      />
    </Card>
  );
}

function DrinkChoices({ title, drinks, selected, error, onChange }: {
  title: string; drinks: LoyaltyDrink[]; selected: string[]; error?: string; onChange: (selected: string[]) => void;
}) {
  const unavailable = selected.filter((id) => !drinks.some((drink) => drink.id === id));
  return (
    <fieldset className="rounded-lg border border-border-light dark:border-border-dark px-3 py-2">
      <legend className="px-1 text-sm font-medium">{title}</legend>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {[...drinks, ...unavailable.map((id) => ({ id, name: 'Напиток больше не доступен в меню' }))].map(({ id, name }) => (
          <label key={id} className="flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" checked={selected.includes(id)} onChange={(event) =>
              onChange(event.target.checked ? [...selected, id] : selected.filter((value) => value !== id))} />
            {name}
          </label>
        ))}
      </div>
      {unavailable.length > 0 && <p className="text-sm text-text-muted">Снимите отметки с недоступных напитков, чтобы сохранить новые условия.</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </fieldset>
  );
}
