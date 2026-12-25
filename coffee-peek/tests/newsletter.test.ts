import { newsletterApi, parseNewsletterPreference } from '../src/api/newsletter';
import { httpClient } from '../src/api/core/httpClient';
import { changeCatalogSession, getCatalogScope } from '../src/lib/catalogSession';

jest.mock('../src/api/core/httpClient', () => ({
  httpClient: { getRaw: jest.fn(), putRaw: jest.fn() },
}));

const pending = { enabled: true, status: 'pending_confirmation', revision: 'r1' };

describe('newsletter preference contract', () => {
  beforeEach(() => { jest.clearAllMocks(); changeCatalogSession('account', true); });

  test('GET reads server state without writing', async () => {
    jest.mocked(httpClient.getRaw).mockResolvedValue(pending);
    await expect(newsletterApi.get()).resolves.toEqual(pending);
    expect(httpClient.getRaw).toHaveBeenCalledWith('/api/v1/me/notifications/newsletter', { requiresAuth: true, signal: undefined });
    expect(httpClient.putRaw).not.toHaveBeenCalled();
  });

  test('explicit opt-out uses the authenticated raw preference endpoint', async () => {
    const result = { enabled: false, status: 'unsubscribed', revision: 'r2' };
    jest.mocked(httpClient.putRaw).mockResolvedValue(result);
    await expect(newsletterApi.set(false, pending.revision, getCatalogScope())).resolves.toEqual(result);
    expect(httpClient.putRaw).toHaveBeenCalledWith('/api/v1/me/notifications/newsletter',
      { enabled: false, revision: 'r1' }, expect.objectContaining({ suppressAuthReplay: true }));
  });

  test('a previous login cannot use its captured revision after the session switches', async () => {
    const oldScope = getCatalogScope();
    changeCatalogSession('replacement');
    await expect(newsletterApi.set(true, pending.revision, oldScope)).rejects.toMatchObject({ name: 'AbortError' });
    expect(httpClient.putRaw).not.toHaveBeenCalled();
  });

  test('waiting for address verification is not a subscription', () => {
    const state = { enabled: true, status: 'pending_email_verification', revision: 'r1' };
    expect(parseNewsletterPreference(state)).toEqual(state);
    expect(() => parseNewsletterPreference({ enabled: true, status: 'subscribed' })).toThrow();
  });

  test('unknown or missing consent state is rejected', () => {
    expect(() => parseNewsletterPreference({ enabled: true, status: 'future' })).toThrow();
    expect(() => parseNewsletterPreference({ enabled: 'true', status: 'subscribed' })).toThrow();
  });
});
