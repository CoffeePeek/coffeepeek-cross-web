const get = jest.fn(), post = jest.fn(), patch = jest.fn();
jest.mock('../src/api/core/httpClient', () => ({ httpClient: { get: (...args: unknown[]) => get(...args), post: (...args: unknown[]) => post(...args), patch: (...args: unknown[]) => patch(...args) } }));
import { acquisition, acquisitionError, type AcquisitionLink } from '../src/api/acquisition';
import { linkPayload, type LinkFields } from '../src/components/acquisition/AcquisitionForms';

beforeEach(() => { jest.clearAllMocks(); get.mockResolvedValue({ data: { items: [], totalItems: 0, totalPages: 0 } }); post.mockResolvedValue({ data: { id: 'created' } }); patch.mockResolvedValue({ data: {} }); });
test('registry lists preserve pagination and cancellation on the gateway client', async () => {
  const signal = new AbortController().signal;
  await acquisition.links({ source: 'threads', page: 3, pageSize: 25 }, signal);
  expect(get).toHaveBeenCalledWith('/api/admin/v1/acquisition-links', { params: { source: 'threads', page: 3, pageSize: 25 }, signal });
});
test('creation uses the operation key supplied by the form, including on retry', async () => {
  const body = { title: 'Threads', source: 'threads', medium: 'organic_social', placement: 'post', destination: { kind: 'home' as const } };
  await acquisition.createLink(body, 'same-key'); await acquisition.createLink(body, 'same-key');
  expect(post.mock.calls).toEqual(Array(2).fill(['/api/admin/v1/acquisition-links', body, { headers: { 'Idempotency-Key': 'same-key' } }]));
});
test('link edits use the displayed revision and never change the immutable source', async () => {
  await acquisition.patchLink({ id: 'link-id', revision: 17 } as AcquisitionLink, { trackingEnabled: false });
  expect(patch).toHaveBeenCalledWith('/api/admin/v1/acquisition-links/link-id', { trackingEnabled: false }, { headers: { 'If-Match': '"17"' } });
  expect(acquisitionError({ status: 412 })).toContain('другим администратором');
});
test('switching destination kinds strips stale hidden form fields and omits empty relations', () => {
  const fields: LinkFields = { title: 'Bio', source: 'instagram', medium: 'organic_social', placement: 'profile_bio', kind: 'home', catalog: 'shops', entityType: 'coffee_shop', slug: 'private-old-value', checkInId: 'old-id', publisherAccountId: '', campaignId: '', expires: '' };
  expect(linkPayload(fields)).toEqual({ title: 'Bio', source: 'instagram', medium: 'organic_social', placement: 'profile_bio', destination: { kind: 'home' } });
  expect(linkPayload({ ...fields, kind: 'entity', slug: 'nice-coffee', publisherAccountId: 'publisher-id' })).toEqual(expect.objectContaining({ destination: { kind: 'entity', entityType: 'coffee_shop', slug: 'nice-coffee' }, publisherAccountId: 'publisher-id' }));
  expect(linkPayload({ ...fields, kind: 'check_in', checkInId: 'public-id' }).destination).toEqual({ kind: 'check_in', id: 'public-id' });
});
