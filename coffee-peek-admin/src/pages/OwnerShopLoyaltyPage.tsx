import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import type { PublishedShop } from '../api/admin/shops';
import { ApiRequestError } from '../api/core/types';
import {
  bindLoyaltyShop, changeLoyaltyStatus, readLoyaltySetup, saveLoyaltyDraft,
  type LoyaltyBenefitKind, type LoyaltyDrink, type LoyaltyProgram, type LoyaltySetup, type LoyaltyStatus,
} from '../api/loyalty';
import { ownerMenuKey, readOwnerMenu } from '../api/ownerCatalogMenu';
import { LoyaltyGuestPreview } from '../components/owner/LoyaltyGuestPreview';
import { LoyaltyJournal } from '../components/owner/LoyaltyJournal';
import { ownerSectionPath } from '../components/owner/OwnerWorkspace';
import { Badge, type BadgeVariant } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Input } from '../components/ui/Input';
import { LoadError } from '../components/ui/LoadError';
import { useUser } from '../contexts/UserContext';
import { getErrorMessage } from '../utils/errors';
import {
  describeBenefit, hasUnpublishedRules, loyaltyFormSchema, toLoyaltyForm, toLoyaltyRules, type LoyaltyFormValues,
} from '../utils/loyaltyProgram';

const statusView: Record<LoyaltyStatus, { label: string; variant: BadgeVariant; hint: string }> = {
  Draft: { label: 'Не включена', variant: 'default', hint: 'Гости не видят программу, пока вы её не включите.' },
  Active: { label: 'Включена', variant: 'approved', hint: 'Гости получают штампы, когда сканируют QR кофейни.' },
  Paused: { label: 'На паузе', variant: 'pending', hint: 'Новые штампы и выгода не начисляются. Накопленные штампы сохранены.' },
  Closing: { label: 'Закрывается', variant: 'pending', hint: 'Изменить программу сейчас нельзя.' },
  Closed: { label: 'Закрыта', variant: 'default', hint: 'Программа больше не действует.' },
};

const benefits: Array<{ kind: LoyaltyBenefitKind; title: string; hint: string }> = [
  { kind: 'FreeDrink', title: 'Бесплатный напиток', hint: 'Например, каждый 7-й в подарок' },
  { kind: 'DrinkDiscount', title: 'Скидка на напиток', hint: 'Например, каждый 7-й со скидкой 50%' },
  { kind: 'PermanentDiscount', title: 'Постоянная скидка', hint: 'Каждый раз, без штампов' },
];

const isConflict = (error: unknown) => error instanceof ApiRequestError && error.status === 409;

/** A retry of the same change reuses its id, so a lost answer never applies the change twice. */
function useRequestIds() {
  const attempts = useRef(new Map<string, { fingerprint: string; id: string }>());
  return (operation: string, value: unknown) => {
    const fingerprint = JSON.stringify(value);
    const previous = attempts.current.get(operation);
    if (previous?.fingerprint === fingerprint) return previous.id;
    const id = crypto.randomUUID();
    attempts.current.set(operation, { fingerprint, id });
    return id;
  };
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
    staleTime: 0,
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
  const reload = async () => (await setup.refetch()).data;

  if (setup.isError) return <LoadError message={getErrorMessage(setup.error, 'Не удалось загрузить программу')} onRetry={() => void reload()} retrying={setup.isFetching} />;
  // The form is filled once, so it must start from the server's answer and not from an older cached one.
  if (!setup.data || !setup.isFetchedAfterMount) return <p role="status" className="text-sm text-text-muted">Загружаем программу…</p>;
  if (setup.data.blocked) return <Card className="p-5">{setup.data.blocked}</Card>;

  const { program } = setup.data;
  const changeSetup = (value: LoyaltySetup) => client.setQueryData(key, value);
  return (
    <div className="space-y-4">
      <ProgramStatus program={program} reload={reload} onChange={(next) => changeSetup({ ...setup.data, program: next })} />
      {menu.isError ? <LoadError message={getErrorMessage(menu.error, 'Не удалось загрузить меню')} onRetry={() => void menu.refetch()} retrying={menu.isFetching} />
        : !menu.data ? <p role="status" className="text-sm text-text-muted">Загружаем меню…</p>
        : menu.data.missingLoyaltyDrinkIds ? <Card className="p-5">Некоторые напитки не связаны с каталогом. Обновите меню, прежде чем менять условия.</Card>
        : !menu.data.loyaltyDrinks.length ? <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm text-text-muted">Программа работает с напитками из меню. Добавьте напитки с ценой.</p>
          <Button asChild><Link to={ownerSectionPath(shop.id, 'menu')}>Добавить напитки</Link></Button>
        </Card>
        : <LoyaltyEditor shop={shop} setup={setup.data} drinks={menu.data.loyaltyDrinks} changeSetup={changeSetup} reload={reload} onDirtyChange={onDirtyChange} />}
      {program && program.status !== 'Draft' && <LoyaltyJournal shopId={shop.id} accountId={accountId} />}
    </div>
  );
}

function ProgramStatus({ program, reload, onChange }: {
  program: LoyaltyProgram | null;
  reload: () => Promise<unknown>;
  onChange: (program: LoyaltyProgram) => void;
}) {
  const [open, setOpen] = useState(false);
  const requestId = useRequestIds();
  const change = useMutation({
    mutationFn: ({ target, action }: { target: LoyaltyProgram; action: 'pause' | 'resume' }) =>
      changeLoyaltyStatus(target, action, requestId(action, target.revision)),
    onSuccess: onChange,
  });
  const view = statusView[program?.status ?? 'Draft'];
  const pausing = program?.status === 'Active';
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
      <div className="min-w-0 space-y-1">
        <Badge variant={view.variant}>{view.label}</Badge>
        <p className="text-sm text-text-muted">{view.hint}</p>
      </div>
      {program && (pausing || program.status === 'Paused') && <>
        <Button className="min-h-11 sm:min-h-9" variant={pausing ? 'secondary' : 'primary'} onClick={() => { change.reset(); setOpen(true); }}>
          {pausing ? 'Поставить на паузу' : 'Возобновить'}
        </Button>
        <ConfirmDialog
          isOpen={open}
          title={pausing ? 'Поставить программу на паузу?' : 'Возобновить программу?'}
          message={pausing ? 'Гости не смогут получать штампы и выгоду, пока вы не возобновите программу. Накопленные штампы сохранятся.'
            : 'Гости снова смогут получать штампы и выгоду. Счёт продолжится с того же места.'}
          confirmLabel={pausing ? 'Поставить на паузу' : 'Возобновить'}
          error={change.error ? isConflict(change.error) ? 'Программа изменилась в другом окне. Закройте это сообщение и проверьте статус.'
            : getErrorMessage(change.error, 'Не удалось изменить статус') : undefined}
          onCancel={() => { setOpen(false); if (isConflict(change.error)) void reload(); }}
          onConfirm={async () => {
            await change.mutateAsync({ target: program, action: pausing ? 'pause' : 'resume' });
            setOpen(false);
          }}
        />
      </>}
    </Card>
  );
}

function LoyaltyEditor({ shop, setup, drinks, changeSetup, reload, onDirtyChange }: {
  shop: PublishedShop;
  setup: LoyaltySetup;
  drinks: LoyaltyDrink[];
  changeSetup: (value: LoyaltySetup) => void;
  reload: () => Promise<LoyaltySetup | undefined>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { program } = setup;
  const [confirming, setConfirming] = useState<LoyaltyFormValues | null>(null);
  const requestId = useRequestIds();
  const form = useForm<LoyaltyFormValues>({
    resolver: zodResolver(loyaltyFormSchema),
    defaultValues: toLoyaltyForm(program?.draft, shop.name),
  });
  const { isDirty, errors } = form.formState;
  useEffect(() => {
    onDirtyChange(isDirty);
    return () => onDirtyChange(false);
  }, [isDirty, onDirtyChange]);

  const persist = async (values: LoyaltyFormValues): Promise<LoyaltySetup & { program: LoyaltyProgram }> => {
    if (program && !isDirty) return { ...setup, program };
    const business = setup.business ?? await bindLoyaltyShop(shop.id, shop.name, requestId('bind', shop.id));
    if (business.shopIds.length !== 1 || business.shopIds[0] !== shop.id || business.pointIds.length !== 1) {
      throw new Error('Сервер вернул другую точку. Изменения не сохранены.');
    }
    if (!setup.business) changeSetup({ business, program });
    const rules = toLoyaltyRules(values, business.pointIds, program?.draft);
    const saved = await saveLoyaltyDraft(business.businessId, rules, requestId('save', [program?.programId, program?.revision, rules]), program);
    const next = { business, program: saved };
    changeSetup(next);
    form.reset(toLoyaltyForm(saved.draft, shop.name));
    return next;
  };
  const save = useMutation({ mutationFn: persist });
  const publish = useMutation({
    mutationFn: async (values: LoyaltyFormValues) => {
      const saved = await persist(values);
      const published = await changeLoyaltyStatus(saved.program, 'publish', requestId('publish', saved.program.revision));
      changeSetup({ ...saved, program: published });
    },
  });
  const refresh = useMutation({
    mutationFn: reload,
    onSuccess: (next) => {
      if (!next) return;
      save.reset();
      publish.reset();
      form.reset(toLoyaltyForm(next.program?.draft, shop.name));
    },
  });

  const values = form.watch();
  const permanent = values.benefitKind === 'PermanentDiscount';
  const known = new Set(drinks.map((drink) => drink.id));
  const hasMissingDrinks = [...(permanent ? [] : values.eligibleDrinkIds), ...values.rewardDrinkIds].some((id) => !known.has(id));
  const error = save.error ?? publish.error;
  const conflict = isConflict(error);
  const busy = save.isPending || publish.isPending || refresh.isPending;
  const locked = busy || conflict || hasMissingDrinks;
  const live = Boolean(program && program.status !== 'Draft');
  const unpublished = !program || isDirty || hasUnpublishedRules(program);
  const setDrinks = (field: 'eligibleDrinkIds' | 'rewardDrinkIds') => (ids: string[]) =>
    form.setValue(field, ids, { shouldDirty: true, shouldValidate: true });

  return (
    <Card className="p-4 sm:p-6">
      <form noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]" onSubmit={form.handleSubmit((valid) => {
        publish.reset();
        save.mutate(valid);
      })}>
        <fieldset disabled={busy} className="min-w-0 space-y-6">
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold">Что получает гость</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {benefits.map(({ kind, title, hint }) => (
                <label key={kind} className="flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border border-border-light p-3 text-sm has-checked:border-primary has-checked:bg-primary/15 has-focus-visible:ring-2 has-focus-visible:ring-focus dark:border-border-dark">
                  <input type="radio" value={kind} className="mt-0.5 accent-primary" {...form.register('benefitKind')} />
                  <span><span className="block font-medium">{title}</span><span className="text-text-muted">{hint}</span></span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            {!permanent && <Field label="Какой напиток по счёту с выгодой" error={errors.everyNth?.message}
              hint={values.everyNth >= 2 ? `Гость покупает ${values.everyNth - 1}, а ${values.everyNth}-й получает с выгодой` : undefined}>
              <Input className="mt-1 min-h-11 sm:min-h-9" type="number" inputMode="numeric" min={2} max={100} {...form.register('everyNth', { valueAsNumber: true })} />
            </Field>}
            {values.benefitKind !== 'FreeDrink' && <Field label="Скидка, %" error={errors.discountPercent?.message}>
              <Input className="mt-1 min-h-11 sm:min-h-9" type="number" inputMode="numeric" min={1} max={99} {...form.register('discountPercent', { valueAsNumber: true })} />
            </Field>}
          </div>

          {!permanent && <DrinkChoices title="За какие напитки ставить штамп" drinks={drinks} selected={values.eligibleDrinkIds}
            error={errors.eligibleDrinkIds?.message} onChange={setDrinks('eligibleDrinkIds')} />}
          <DrinkChoices title={values.benefitKind === 'FreeDrink' ? 'Какие напитки можно взять бесплатно' : 'На какие напитки действует скидка'}
            drinks={drinks} selected={values.rewardDrinkIds} error={errors.rewardDrinkIds?.message} onChange={setDrinks('rewardDrinkIds')} />

          <fieldset className="min-w-0 space-y-3">
            <legend className="mb-2 text-sm font-semibold">Ограничения</legend>
            {!permanent && <Field label="Не чаще одного штампа за, часов" error={errors.stampIntervalHours?.message}
              hint="Для каждого гостя. Второй напиток в том же заказе не считается.">
              <Input className="mt-1 min-h-11 sm:min-h-9 sm:max-w-40" type="number" inputMode="numeric" min={1} max={168} {...form.register('stampIntervalHours', { valueAsNumber: true })} />
            </Field>}
            <Toggle label="Принимать печатный QR" hint={values.printedQrStamps ? 'Работают и QR на стойке, и QR с телефона бариста.'
              : 'Работает только QR с телефона бариста: он меняется каждую минуту, и старое фото не подойдёт.'}>
              <input type="checkbox" className="mt-0.5 size-4 accent-primary" {...form.register('printedQrStamps')} />
            </Toggle>
            {!permanent && <Toggle label="Штампы сгорают" hint={values.stampsExpire ? 'Срок считается от последнего штампа.' : 'Сейчас штампы хранятся без срока.'}>
              <input type="checkbox" className="mt-0.5 size-4 accent-primary" {...form.register('stampsExpire')} />
            </Toggle>}
            {!permanent && values.stampsExpire && <Field label="Через сколько дней сгорают" error={errors.stampValidityDays?.message}>
              <Input className="mt-1 min-h-11 sm:min-h-9 sm:max-w-40" type="number" inputMode="numeric" min={1} max={3650} {...form.register('stampValidityDays', { valueAsNumber: true })} />
            </Field>}
          </fieldset>

          <Field label="Название программы" error={errors.name?.message}>
            <Input className="mt-1 min-h-11 sm:min-h-9" maxLength={200} {...form.register('name')} />
          </Field>
        </fieldset>

        <LoyaltyGuestPreview shopName={shop.name} values={values} drinks={drinks} />

        <div className="space-y-3 lg:col-span-2">
          {live && unpublished && <p className="text-sm text-text-muted">Изменения не действуют для гостей, пока вы их не примените.</p>}
          {error && !confirming && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{conflict
            ? 'Программа изменилась в другом окне. Обновите её, несохранённые изменения здесь пропадут.'
            : getErrorMessage(error, 'Не удалось сохранить программу')}</p>}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {unpublished && <Button className="min-h-11 sm:min-h-9" disabled={locked} onClick={form.handleSubmit((valid) => {
              save.reset();
              publish.reset();
              setConfirming(valid);
            })}>{live ? 'Применить изменения' : 'Включить программу'}</Button>}
            <Button className="min-h-11 sm:min-h-9" type="submit" variant="secondary" loading={save.isPending} disabled={locked || Boolean(program && !isDirty)}>Сохранить черновик</Button>
            {conflict && <Button className="min-h-11 sm:min-h-9" variant="secondary" loading={refresh.isPending} onClick={() => refresh.mutate()}>Обновить программу</Button>}
          </div>
        </div>
      </form>
      <ConfirmDialog
        isOpen={confirming !== null}
        title={live ? 'Применить новые условия?' : 'Включить программу?'}
        message={confirming ? `${describeBenefit(confirming)}. ${live
          ? 'Гости с начатой картой закончат круг по старым условиям. Лимит и правила для печатного QR изменятся сразу.'
          : `Программа заработает для всех гостей «${shop.name}», вступать никому не нужно.`}` : ''}
        confirmLabel={live ? 'Применить' : 'Включить'}
        error={publish.error ? conflict ? 'Программа изменилась в другом окне. Закройте это сообщение и обновите её.'
          : getErrorMessage(publish.error, 'Не удалось включить программу') : undefined}
        onCancel={() => setConfirming(null)}
        onConfirm={async () => {
          if (!confirming || conflict) return;
          await publish.mutateAsync(confirming);
          setConfirming(null);
        }}
      />
    </Card>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium">{label}{children}</label>
      {error ? <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-300">{error}</p>
        : hint && <p className="mt-1 text-sm text-text-muted">{hint}</p>}
    </div>
  );
}

function Toggle({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-2 text-sm">
      {children}
      <span><span className="block font-medium">{label}</span><span className="text-text-muted">{hint}</span></span>
    </label>
  );
}

function DrinkChoices({ title, drinks, selected, error, onChange }: {
  title: string; drinks: LoyaltyDrink[]; selected: string[]; error?: string; onChange: (selected: string[]) => void;
}) {
  const unavailable = selected.filter((id) => !drinks.some((drink) => drink.id === id));
  const all = drinks.every((drink) => selected.includes(drink.id));
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold">{title}</legend>
      <Button variant="ghost" size="sm" className="-ml-3 min-h-11 sm:min-h-8" onClick={() => onChange(all ? unavailable : [...drinks.map((drink) => drink.id), ...unavailable])}>
        {all ? 'Снять все' : 'Выбрать все'}
      </Button>
      <div className="grid gap-x-4 rounded-lg border border-border-light px-3 py-1 dark:border-border-dark sm:grid-cols-2">
        {[...drinks, ...unavailable.map((id) => ({ id, name: 'Напитка больше нет в меню' }))].map(({ id, name }) => (
          <label key={id} className="flex min-h-11 min-w-0 items-center gap-2 text-sm sm:min-h-9">
            <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={selected.includes(id)} onChange={(event) =>
              onChange(event.target.checked ? [...selected, id] : selected.filter((value) => value !== id))} />
            <span className="min-w-0 break-words">{name}</span>
          </label>
        ))}
      </div>
      {unavailable.length > 0 && <p className="mt-1 text-sm text-text-muted">Снимите отметки с напитков, которых больше нет в меню, чтобы сохранить условия.</p>}
      {error && <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-300">{error}</p>}
    </fieldset>
  );
}
