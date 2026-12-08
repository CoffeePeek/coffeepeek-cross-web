jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: jest.fn() } }));
jest.mock('../src/api/core/apiConfig', () => ({ API_ENDPOINTS: { ADMIN: { USERS: '/api/admin/users' } } }));
import { getAdminUsers } from '../src/api/admin';
import { httpClient } from '../src/api/core/httpClient';
import { readUserActivitySearch } from '../src/utils/adminUserActivity';

const activity = { homeCheckIns: 3, shopCheckIns: 4, addedShops: 2, addedRoasters: 1, edits: 5 };
beforeEach(() => jest.clearAllMocks());

test('period metrics and complete-list sorting are sent to the server and its order and paging are retained', async () => {
  const rows = [{ id: 'zero', activity: { ...activity, homeCheckIns: 0 } }, { id: 'active', activity }];
  const window = { period: 'week', startsAtUtc: '2026-12-06T21:00:00Z', endsAtUtc: '2026-12-13T21:00:00Z', timeZone: 'Europe/Minsk', asOfUtc: '2026-12-08T10:00:00Z' };
  jest.mocked(httpClient.get).mockResolvedValue({ data: { items: rows, totalItems: 80, totalPages: 4, currentPage: 2, pageSize: 20, activityPeriod: window } } as never);
  const params = { page: 2, pageSize: 20, period: 'week' as const, sortBy: 'homeCheckIns' as const, sortDirection: 'asc' as const, role: 'User' as const, activity: 'Last7Days' as const, search: 'coffee' };
  const result = await getAdminUsers(params);
  expect(httpClient.get).toHaveBeenLastCalledWith('/api/admin/users', { params, cache: 'no-store' });
  expect(result.data).toMatchObject({ totalCount: 80, totalPages: 4, page: 2, pageSize: 20, activityPeriod: window });
  expect(result.data.items.map(user => user.id)).toEqual(['zero', 'active']);
  expect(result.data.items.map(user => user.activity)).toEqual(rows.map(row => row.activity));
});

test.each([undefined, null, {}, { ...activity, edits: -1 }, { ...activity, homeCheckIns: '3' }, { ...activity, addedRoasters: 1.5 }])('missing or malformed activity is unavailable rather than a zero fallback: %j', async value => {
  jest.mocked(httpClient.get).mockResolvedValue({ data: { items: [{ id: 'old-api', checkInCount: 99, addedShopsCount: 88, activity: value }] } } as never);
  expect((await getAdminUsers({})).data.items[0].activity).toBeNull();
});

test('real zero metrics remain numeric zero', async () => {
  const zero = Object.fromEntries(Object.keys(activity).map(key => [key, 0]));
  jest.mocked(httpClient.get).mockResolvedValue({ data: { items: [{ id: 'new-user', activity: zero }] } } as never);
  expect((await getAdminUsers({})).data.items[0].activity).toEqual(zero);
});

test('unavailable statistics propagate the server error', async () => {
  jest.mocked(httpClient.get).mockRejectedValue(new Error('Statistics unavailable'));
  await expect(getAdminUsers({ period: 'month', sortBy: 'edits' })).rejects.toThrow('Statistics unavailable');
});

test('URL options accept only supported server period and sorting values', () => {
  expect(readUserActivitySearch(new URLSearchParams('period=week&sortBy=edits&sortDirection=asc'))).toEqual({ period: 'week', sortBy: 'edits', sortDirection: 'asc' });
  expect(readUserActivitySearch(new URLSearchParams('period=points&sortBy=rank&sortDirection=random'))).toEqual({ period: 'all', sortBy: 'createdAtUtc', sortDirection: 'desc' });
});
