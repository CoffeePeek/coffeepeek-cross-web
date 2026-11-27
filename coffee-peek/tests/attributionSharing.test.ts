const share = jest.fn(), download = jest.fn(), capture = jest.fn();
jest.mock('../src/api/attribution', () => ({ attributionApi: { share: (...args: unknown[]) => share(...args), download: (...args: unknown[]) => download(...args) } }));
jest.mock('../src/lib/analytics', () => ({ getAnalyticsIdentity: () => null, captureAnalyticsEvent: (...args: unknown[]) => capture(...args) }));
jest.mock('../src/lib/analyticsConsent', () => ({ getAnalyticsConsent: () => 'declined' }));
import { attributedDownloadPath, configureAttribution, getAttribution, prepareShareUrl, shareCompleted, sharePublicContent } from '../src/lib/attribution';

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { location: { origin: 'https://coffeepeek.by' } } });
  configureAttribution('test', 'staging', null);
});
afterAll(() => {
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow); else Reflect.deleteProperty(globalThis, 'window');
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator); else Reflect.deleteProperty(globalThis, 'navigator');
});
test('guest shares a canonical public URL without a request or leaked incoming marker', async () => {
  expect(await prepareShareUrl('/coffees/coffee?cp_link=incoming#private', 'coffee_detail')).toBe('https://coffeepeek.by/coffees/coffee');
  expect(share).not.toHaveBeenCalled();
});
test('signed-in sharing still creates a functional owner link when analytics is denied', async () => {
  configureAttribution('test', 'staging', 'account-a');
  share.mockResolvedValue({ publicUrl: 'https://coffeepeek.by/l/new_public_code_123' });
  expect(await prepareShareUrl('/users/public-user', 'profile')).toBe('https://coffeepeek.by/l/new_public_code_123');
  expect(share).toHaveBeenCalledWith({ kind: 'entity', entityType: 'user', slug: 'public-user' }, 'profile', undefined);
  shareCompleted('profile', 'clipboard'); expect(capture).not.toHaveBeenCalled();
});
test('download handoff without consent contains only functional code, and a failure keeps the stable path', async () => {
  getAttribution().setCode('valid_public_code_123');
  download.mockResolvedValue({ downloadPath: '/download/android?handoff=opaque_123' });
  expect(await attributedDownloadPath('google_play', '/download/android')).toBe('/download/android?handoff=opaque_123');
  expect(download).toHaveBeenCalledWith('google_play', 'valid_public_code_123', undefined, undefined);
  download.mockRejectedValue(new TypeError('offline'));
  expect(await attributedDownloadPath('google_play', '/download/android')).toBe('/download/android');
});
test('a browser share activation error falls back to clipboard, but cancellation does not', async () => {
  const systemShare = jest.fn().mockRejectedValueOnce(new DOMException('Activation expired', 'NotAllowedError')).mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'));
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { share: systemShare, clipboard: { writeText } } });
  const data = { title: 'Coffee Peek', url: 'https://coffeepeek.by/coffees/example' };
  expect(await sharePublicContent(data, 'coffee_detail')).toBe('copied');
  expect(writeText).toHaveBeenCalledTimes(1);
  expect(await sharePublicContent(data, 'coffee_detail')).toBe('cancelled');
  expect(writeText).toHaveBeenCalledTimes(1); expect(capture).not.toHaveBeenCalled();
});
