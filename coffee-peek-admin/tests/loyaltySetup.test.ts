import { httpClient } from '../src/api/core/httpClient';
import { changeLoyaltyStatus, readLoyaltyDrinks, readLoyaltySetup, saveLoyaltyDraft, type LoyaltyProgram, type LoyaltyRules } from '../src/api/loyalty';

jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: { COFFEE_SHOP: { BY_SLUG: (slug: string) => `/shop/${slug}` } } }));
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn(), post: jest.fn(), put: jest.fn() } }));

const get = jest.mocked(httpClient.get);
const post = jest.mocked(httpClient.post);
const put = jest.mocked(httpClient.put);
const business = { businessId: 'business', shopIds: ['shop'], pointIds: ['point'] };
const rules: LoyaltyRules = {
  name: 'Штампы', threshold: 6, eligibleDrinkIds: ['latte'], rewardDrinkIds: ['espresso'],
  pointIds: ['point'], discountedAccrual: false, rewardValidityDays: 90,
  benefitKind: 'FreeDrink', discountPercent: null, stampIntervalHours: 3, printedQrStamps: true, stampValidityDays: null,
};
const program: LoyaltyProgram = {
  businessId: 'business', programId: 'program', name: 'Штампы', status: 'Draft',
  revision: 3, draft: rules, publishedRule: null,
};
const result = <T>(data: T) => ({ success: true, message: '', data });

beforeEach(() => jest.resetAllMocks());

test('finds an existing point and opens its draft across paginated owner data', async () => {
  get.mockResolvedValueOnce(result({ items: [], nextCursor: 'next' }))
    .mockResolvedValueOnce(result({ items: [business], nextCursor: null }))
    .mockResolvedValueOnce(result({ items: [{ programId: 'program', status: 0 }], nextCursor: null }))
    .mockResolvedValueOnce(result({ ...program, status: 0 }));
  await expect(readLoyaltySetup('shop')).resolves.toEqual({ business, program });
  expect(get).toHaveBeenNthCalledWith(2, '/api/loyalty/owner/businesses', expect.objectContaining({ params: { limit: 50, cursor: 'next' } }));
  expect(get).toHaveBeenNthCalledWith(4, '/api/loyalty/owner/programs/program', expect.objectContaining({ params: { businessId: 'business' } }));
  expect(post).not.toHaveBeenCalled();
});

test('refuses to edit multi-point programs from this screen', async () => {
  get.mockResolvedValueOnce(result({ items: [{ ...business, shopIds: ['shop', 'another'], pointIds: ['point', 'two'] }], nextCursor: null }));
  await expect(readLoyaltySetup('shop')).resolves.toMatchObject({ program: null, blocked: expect.any(String) });
  expect(get).toHaveBeenCalledTimes(1);
});

test('lists only present menu drinks with canonical identifiers', async () => {
  get.mockResolvedValueOnce(result({ menu: { items: [
    { slug: 'latte', drinkDefinitionId: 'latte', nameRu: 'Латте', availability: 'Present' },
    { slug: 'unknown', availability: 'Unknown' },
    { slug: 'other', availability: 'Present' },
    { slug: 'espresso', drinkDefinitionId: 'espresso', availability: 1, nameEn: 'Espresso' },
  ] } }));
  await expect(readLoyaltyDrinks('shop')).resolves.toEqual([{ id: 'latte', name: 'Латте' }, { id: 'espresso', name: 'Espresso' }]);
  get.mockResolvedValueOnce(result({ menu: { items: [{ slug: 'latte', availability: 'Present' }] } }));
  await expect(readLoyaltyDrinks('shop')).rejects.toThrow('идентификаторы напитков');
});

test('save and publish are distinct writes and use the exact saved revision', async () => {
  put.mockResolvedValueOnce(result({ ...program, revision: 4 }));
  post.mockResolvedValueOnce(result({ ...program, revision: 5, status: 'Active' }));
  const saved = await saveLoyaltyDraft('business', rules, 'save-id', program);
  expect(put).toHaveBeenCalledWith('/api/loyalty/owner/programs/program/draft', {
    businessId: 'business', requestId: 'save-id', expectedRevision: 3, rules,
  });
  expect(post).not.toHaveBeenCalled();
  await expect(changeLoyaltyStatus(saved, 'publish', 'publish-id')).resolves.toMatchObject({ status: 'Active' });
  expect(post).toHaveBeenCalledWith('/api/loyalty/owner/programs/program/publish', {
    businessId: 'business', requestId: 'publish-id', expectedRevision: 4,
  });
});
