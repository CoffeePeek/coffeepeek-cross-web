const get = jest.fn(), post = jest.fn(), remove = jest.fn();
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: (...args: unknown[]) => get(...args), post: (...args: unknown[]) => post(...args), delete: (...args: unknown[]) => remove(...args) } }));
import { attributionApi, type AttributionContext } from '../src/api/attribution';

beforeEach(() => { jest.clearAllMocks(); post.mockResolvedValue({ data: {} }); remove.mockResolvedValue({}); });
const context: AttributionContext = { platform: 'web', appVersion: 'test', environment: 'staging', permissionBasis: 'browser_opt_in', permissionPolicyVersion: 'acquisition-v1', sdkDistinctId: 'sdk-owned' };
test('touch body has no claimed account ID and keeps one observation key across retries', async () => {
  await attributionApi.touch({ kind: 'tracked_link', code: 'public_code_123456' }, context, 'operation-key', 'observer-secret');
  expect(post).toHaveBeenCalledWith('/api/v1/attribution/touches', { contractVersion: 1, observationId: 'operation-key', entry: { kind: 'tracked_link', code: 'public_code_123456' }, context }, expect.objectContaining({ headers: { 'Idempotency-Key': 'operation-key', 'X-Attribution-Observer': 'observer-secret' }, cache: 'no-store' }));
});
test('observer revocation omits account credentials and accepts a capability by itself', async () => {
  await attributionApi.revoke('observer-secret');
  expect(remove).toHaveBeenCalledWith('/api/v1/attribution/observer', expect.objectContaining({ skipAuthHeader: true, requiresAuth: false, credentials: 'omit', headers: { 'X-Attribution-Observer': 'observer-secret' } }));
});
test('functional share sends only destination and placement', async () => {
  await attributionApi.share({ kind: 'home' }, 'settings');
  expect(post.mock.calls[0][1]).toEqual({ destination: { kind: 'home' }, placement: 'settings' });
  expect(post.mock.calls[0][2].headers).toEqual({ 'Idempotency-Key': expect.any(String) });
});
test('download intent omits absent telemetry, without empty null union fields', async () => {
  await attributionApi.download('app_store', 'public_code_123456');
  expect(post.mock.calls[0][1]).toEqual({ contractVersion: 1, channel: 'app_store', code: 'public_code_123456' });
});
