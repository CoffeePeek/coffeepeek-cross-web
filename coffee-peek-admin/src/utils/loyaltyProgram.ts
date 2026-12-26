import { z } from 'zod';
import type { LoyaltyBenefitKind, LoyaltyProgram, LoyaltyRules } from '../api/loyalty';

const DEFAULT_INTERVAL_HOURS = 3;
const DEFAULT_VALIDITY_DAYS = 90;
const DEFAULT_EVERY_NTH = 7;

// An emptied number input is NaN. Only the fields the owner can see are checked below.
const numberInput = z.union([z.number(), z.nan()]);
const drinkIds = z.array(z.string()).max(200, 'Не больше 200 напитков');

export const loyaltyFormSchema = z.object({
  name: z.string().trim().min(1, 'Введите название').max(200, 'Не больше 200 символов'),
  benefitKind: z.enum(['FreeDrink', 'DrinkDiscount', 'PermanentDiscount']),
  everyNth: numberInput,
  discountPercent: numberInput,
  eligibleDrinkIds: drinkIds,
  rewardDrinkIds: drinkIds.min(1, 'Выберите хотя бы один напиток'),
  stampIntervalHours: numberInput,
  printedQrStamps: z.boolean(),
  stampsExpire: z.boolean(),
  stampValidityDays: numberInput,
}).superRefine((values, context) => {
  const whole = (path: 'everyNth' | 'discountPercent' | 'stampIntervalHours' | 'stampValidityDays', min: number, max: number) => {
    const value = values[path];
    if (!Number.isInteger(value) || value < min || value > max) {
      context.addIssue({ code: 'custom', path: [path], message: `Введите целое число от ${min} до ${max}` });
    }
  };
  if (values.benefitKind !== 'FreeDrink') whole('discountPercent', 1, 99);
  if (values.benefitKind === 'PermanentDiscount') return;
  whole('everyNth', 2, 100);
  whole('stampIntervalHours', 1, 168);
  if (values.stampsExpire) whole('stampValidityDays', 1, 3650);
  if (!values.eligibleDrinkIds.length) {
    context.addIssue({ code: 'custom', path: ['eligibleDrinkIds'], message: 'Выберите хотя бы один напиток' });
  }
});
export type LoyaltyFormValues = z.infer<typeof loyaltyFormSchema>;

/** The server counts paid drinks before the benefit; owners think of "every 7th", which is six paid and the seventh. */
export function toLoyaltyForm(draft: LoyaltyRules | undefined, shopName: string): LoyaltyFormValues {
  return {
    name: draft?.name ?? shopName.slice(0, 200),
    benefitKind: draft?.benefitKind ?? 'FreeDrink',
    everyNth: draft && draft.benefitKind !== 'PermanentDiscount' ? draft.threshold + 1 : DEFAULT_EVERY_NTH,
    discountPercent: draft?.discountPercent ?? 10,
    eligibleDrinkIds: draft?.eligibleDrinkIds ?? [],
    rewardDrinkIds: draft?.rewardDrinkIds ?? [],
    stampIntervalHours: draft?.stampIntervalHours ?? DEFAULT_INTERVAL_HOURS,
    printedQrStamps: draft?.printedQrStamps ?? true,
    stampsExpire: draft?.stampValidityDays != null,
    stampValidityDays: draft?.stampValidityDays ?? DEFAULT_VALIDITY_DAYS,
  };
}

export function toLoyaltyRules(values: LoyaltyFormValues, pointIds: string[], draft?: LoyaltyRules): LoyaltyRules {
  const permanent = values.benefitKind === 'PermanentDiscount';
  return {
    name: values.name.trim(),
    benefitKind: values.benefitKind,
    threshold: permanent ? 1 : values.everyNth - 1,
    discountPercent: values.benefitKind === 'FreeDrink' ? null : values.discountPercent,
    eligibleDrinkIds: permanent ? values.rewardDrinkIds : values.eligibleDrinkIds,
    rewardDrinkIds: values.rewardDrinkIds,
    pointIds,
    stampIntervalHours: permanent ? DEFAULT_INTERVAL_HOURS : values.stampIntervalHours,
    printedQrStamps: values.printedQrStamps,
    stampValidityDays: !permanent && values.stampsExpire ? values.stampValidityDays : null,
    discountedAccrual: draft?.discountedAccrual ?? false,
    rewardValidityDays: draft?.rewardValidityDays ?? 90,
  };
}

export function hasUnpublishedRules({ name, draft, publishedRule }: LoyaltyProgram): boolean {
  if (!publishedRule || name !== draft.name) return true;
  const plain = ['benefitKind', 'threshold', 'discountPercent', 'stampIntervalHours', 'printedQrStamps', 'stampValidityDays',
    'discountedAccrual', 'rewardValidityDays'] as const;
  const sets = ['eligibleDrinkIds', 'rewardDrinkIds', 'pointIds'] as const;
  return plain.some((key) => (publishedRule[key] ?? null) !== (draft[key] ?? null)) ||
    sets.some((key) => publishedRule[key].length !== draft[key].length || publishedRule[key].some((id) => !draft[key].includes(id)));
}

type Terms = { benefitKind: LoyaltyBenefitKind; everyNth: number; discountPercent: number };

export function describeBenefit({ benefitKind, everyNth, discountPercent }: Terms): string {
  if (benefitKind === 'PermanentDiscount') return `Постоянная скидка ${discountPercent}%`;
  return `Каждый ${everyNth}-й напиток ${benefitKind === 'FreeDrink' ? 'бесплатно' : `со скидкой ${discountPercent}%`}`;
}

/** What the guest reads before and at the benefit, or null while the numbers are not valid. */
export function guestPreview({ benefitKind, everyNth, discountPercent }: Terms) {
  const percentValid = Number.isInteger(discountPercent) && discountPercent >= 1 && discountPercent <= 99;
  if (benefitKind !== 'FreeDrink' && !percentValid) return null;
  if (benefitKind === 'PermanentDiscount') return { stamps: null, before: null, benefit: `Ваша скидка ${discountPercent}%` };
  if (!Number.isInteger(everyNth) || everyNth < 2 || everyNth > 100) return null;
  const free = benefitKind === 'FreeDrink';
  return {
    stamps: everyNth - 1,
    before: `${everyNth - 1} из ${everyNth}, следующий ${free ? 'бесплатно' : `со скидкой ${discountPercent}%`}`,
    benefit: free ? 'Этот напиток бесплатный' : `Этот напиток со скидкой ${discountPercent}%`,
  };
}
