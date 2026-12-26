import { Check, Gift } from 'lucide-react';
import type { ReactNode } from 'react';
import type { LoyaltyDrink } from '../../api/loyalty';
import { guestPreview, type LoyaltyFormValues } from '../../utils/loyaltyProgram';

const MAX_DOTS = 12;
const MAX_NAMES = 4;

export function LoyaltyGuestPreview({ shopName, values, drinks }: {
  shopName: string;
  values: Pick<LoyaltyFormValues, 'benefitKind' | 'everyNth' | 'discountPercent' | 'rewardDrinkIds'>;
  drinks: LoyaltyDrink[];
}) {
  const preview = guestPreview(values);
  const names = drinks.filter((drink) => values.rewardDrinkIds.includes(drink.id)).map((drink) => drink.name);
  const rest = names.length - MAX_NAMES;
  return (
    <aside aria-label="Что увидит гость" className="min-w-0 space-y-3 lg:sticky lg:top-4 lg:self-start">
      <div>
        <p className="text-sm font-semibold">Что увидит гость</p>
        <p className="text-sm text-text-muted">Пример экрана чекина после скана QR</p>
      </div>
      {!preview ? <p className="text-sm text-text-muted">Заполните условия, и здесь появится пример.</p> : <>
        {preview.stamps !== null && <GuestCard caption={`После ${preview.stamps}-го напитка`} shopName={shopName}>
          {values.everyNth <= MAX_DOTS && <div aria-hidden="true" className="flex flex-wrap gap-1.5">
            {Array.from({ length: preview.stamps }, (_, index) => (
              <span key={index} className="grid size-7 place-items-center rounded-full bg-primary text-stone-950"><Check className="size-4" /></span>
            ))}
            <span className="grid size-7 place-items-center rounded-full border border-dashed border-primary"><Gift className="size-4" /></span>
          </div>}
          <p className="font-semibold">{preview.before}</p>
        </GuestCard>}
        <GuestCard caption={preview.stamps === null ? 'При каждом скане' : 'При следующем скане'} shopName={shopName}>
          <p className="text-lg font-bold leading-tight">{preview.benefit}</p>
          {names.length > 0 && <p className="break-words text-sm text-text-muted dark:text-stone-300">
            {names.slice(0, MAX_NAMES).join(', ')}{rest > 0 && ` и ещё ${rest}`}
          </p>}
          <p className="text-sm">Покажите этот экран бариста</p>
        </GuestCard>
      </>}
    </aside>
  );
}

function GuestCard({ caption, shopName, children }: { caption: string; shopName: string; children: ReactNode }) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 text-xs text-text-muted">{caption}</figcaption>
      <div className="space-y-2 rounded-xl border border-border-light bg-stone-50 p-4 dark:border-border-dark dark:bg-white/5">
        <p className="truncate text-sm text-text-muted dark:text-stone-300">{shopName}</p>
        {children}
      </div>
    </figure>
  );
}
