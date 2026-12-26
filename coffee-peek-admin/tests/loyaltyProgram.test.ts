import type { LoyaltyProgram, LoyaltyRules } from '../src/api/loyalty';
import {
  describeBenefit, guestPreview, hasUnpublishedRules, loyaltyFormSchema, toLoyaltyForm, toLoyaltyRules,
} from '../src/utils/loyaltyProgram';

const rules: LoyaltyRules = {
  name: 'Кофе', threshold: 6, eligibleDrinkIds: ['latte', 'espresso'], rewardDrinkIds: ['latte'], pointIds: ['point'],
  discountedAccrual: true, rewardValidityDays: 30, benefitKind: 'FreeDrink', discountPercent: null,
  stampIntervalHours: 5, printedQrStamps: false, stampValidityDays: 60,
};
const issues = (value: unknown) => loyaltyFormSchema.safeParse(value).error?.issues.map((issue) => issue.path[0]) ?? [];

test('"every 7th" is six paid drinks on the server, and stored rules survive a round trip', () => {
  const form = toLoyaltyForm(rules, 'Кофейня');
  expect(form).toMatchObject({ everyNth: 7, stampsExpire: true, stampValidityDays: 60 });
  expect(toLoyaltyRules(form, ['point'], rules)).toEqual(rules);
});

test('a new program starts from the approved defaults', () => {
  const form = toLoyaltyForm(undefined, 'Кофейня');
  expect(form).toMatchObject({ name: 'Кофейня', benefitKind: 'FreeDrink', everyNth: 7, stampIntervalHours: 3, printedQrStamps: true, stampsExpire: false });
  expect(toLoyaltyRules({ ...form, eligibleDrinkIds: ['a'], rewardDrinkIds: ['a'] }, ['point']))
    .toMatchObject({ threshold: 6, discountPercent: null, stampValidityDays: null, discountedAccrual: false, rewardValidityDays: 90 });
});

test('a permanent discount has no round, limit or expiry and ignores their hidden inputs', () => {
  const form = { ...toLoyaltyForm(rules, ''), benefitKind: 'PermanentDiscount' as const, discountPercent: 10,
    everyNth: NaN, stampIntervalHours: NaN, eligibleDrinkIds: [] };
  expect(issues(form)).toEqual([]);
  const saved = toLoyaltyRules(form, ['point'], rules);
  expect(saved).toMatchObject({ threshold: 1, discountPercent: 10, eligibleDrinkIds: ['latte'], stampIntervalHours: 3, stampValidityDays: null });
  expect(toLoyaltyForm(saved, '').everyNth).toBe(7);
});

test('checks only the fields the owner can see', () => {
  const form = toLoyaltyForm(rules, '');
  expect(issues({ ...form, discountPercent: NaN })).toEqual([]);
  expect(issues({ ...form, benefitKind: 'DrinkDiscount', discountPercent: 100 })).toEqual(['discountPercent']);
  expect(issues({ ...form, everyNth: 1, stampIntervalHours: 169, stampValidityDays: 0, eligibleDrinkIds: [] }))
    .toEqual(['everyNth', 'stampIntervalHours', 'stampValidityDays', 'eligibleDrinkIds']);
  expect(issues({ ...form, stampsExpire: false, stampValidityDays: NaN })).toEqual([]);
});

test('any changed guest setting counts as unpublished, the order of drinks does not', () => {
  const { name: _name, ...published } = rules;
  const program: LoyaltyProgram = { businessId: 'b', programId: 'p', name: 'Кофе', status: 'Active', revision: 1, draft: rules,
    publishedRule: { ...published, eligibleDrinkIds: ['espresso', 'latte'] } };
  expect(hasUnpublishedRules(program)).toBe(false);
  for (const change of [{ printedQrStamps: true }, { stampIntervalHours: 3 }, { stampValidityDays: null },
    { benefitKind: 'DrinkDiscount' as const, discountPercent: 5 }, { rewardDrinkIds: ['espresso'] }, { name: 'Новое' }]) {
    expect(hasUnpublishedRules({ ...program, draft: { ...rules, ...change } })).toBe(true);
  }
  expect(hasUnpublishedRules({ ...program, publishedRule: null })).toBe(true);
});

test('tells the guest where they are and what they get', () => {
  const free = { benefitKind: 'FreeDrink' as const, everyNth: 7, discountPercent: 10 };
  expect(guestPreview(free)).toEqual({ stamps: 6, before: '6 из 7, следующий бесплатно', benefit: 'Этот напиток бесплатный' });
  expect(guestPreview({ ...free, benefitKind: 'DrinkDiscount' })?.before).toBe('6 из 7, следующий со скидкой 10%');
  expect(guestPreview({ ...free, benefitKind: 'PermanentDiscount', everyNth: NaN })).toEqual({ stamps: null, before: null, benefit: 'Ваша скидка 10%' });
  expect(guestPreview({ ...free, everyNth: NaN })).toBeNull();
  expect(describeBenefit(free)).toBe('Каждый 7-й напиток бесплатно');
});
