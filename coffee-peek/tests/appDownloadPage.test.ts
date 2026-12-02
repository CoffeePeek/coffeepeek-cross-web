jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));
jest.mock('../src/hooks/queries/useMobileAppDownloads', () => ({ useMobileAppDownloads: jest.fn() }));
jest.mock('../src/hooks/usePageTitle', () => ({ usePageTitle: jest.fn() }));
jest.mock('../src/components/Header', () => ({ __esModule: true, default: () => null }));
jest.mock('../src/components/mobile-app/MobileAppDownload', () => ({ __esModule: true, default: () => null }));
jest.mock('qrcode.react', () => ({ QRCodeSVG: () => null }));
jest.mock('../src/lib/attribution', () => ({ attributedDownloadPath: jest.fn() }));
jest.mock('../src/utils/appDownload', () => ({ APP_DOWNLOAD_URL: 'https://coffeepeek.by/download/auto', getAutoDownloadPath: jest.fn() }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import AppDownloadPage from '../src/pages/AppDownloadPage';
import { useMobileAppDownloads } from '../src/hooks/queries/useMobileAppDownloads';
import { getAutoDownloadPath } from '../src/utils/appDownload';
import { attributedDownloadPath } from '../src/lib/attribution';

const config = { android: { googlePlay: { available: true, url: 'https://play.google.com/store/apps/details?id=by.coffeepeek' }, apk: { available: false } }, ios: { appStore: { available: false } } };
const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
let effects: React.EffectCallback[];
let replace: jest.Mock;
const render = (autoRedirect?: boolean) => renderToStaticMarkup(React.createElement(MemoryRouter, {}, React.createElement(AppDownloadPage, { autoRedirect })));

beforeEach(() => {
  jest.clearAllMocks();
  effects = [];
  replace = jest.fn();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { location: { search: '', replace } } });
  jest.spyOn(React, 'useEffect').mockImplementation(effect => { effects.push(effect); });
  jest.mocked(useMobileAppDownloads).mockReturnValue({ data: config, isError: false } as never);
  jest.mocked(getAutoDownloadPath).mockReturnValue('/download/android');
  jest.mocked(attributedDownloadPath).mockResolvedValue('/download/android?handoff=synthetic');
});

afterEach(() => {
  jest.restoreAllMocks();
  if (windowDescriptor) Object.defineProperty(globalThis, 'window', windowDescriptor);
  else Reflect.deleteProperty(globalThis, 'window');
});

test('manual installation options remain open without a profile or automatic store redirect', () => {
  const html = render(false);
  effects.forEach(effect => effect());
  expect(html).toContain('app-download-title');
  expect(html).toContain('Выбери удобный способ установки CoffeePeek.');
  expect(html).toContain('href="/"');
  expect(html).not.toContain('href="/settings');
  expect(html).not.toContain('href="/profile');
  expect(getAutoDownloadPath).not.toHaveBeenCalled();
  expect(attributedDownloadPath).not.toHaveBeenCalled();
  expect(replace).not.toHaveBeenCalled();
});

test('automatic download page keeps its existing attributed store redirect', async () => {
  render();
  effects.forEach(effect => effect());
  await Promise.resolve();
  expect(getAutoDownloadPath).toHaveBeenCalledWith(config, navigator);
  expect(attributedDownloadPath).toHaveBeenCalledWith('google_play', '/download/android');
  expect(replace).toHaveBeenCalledWith('/download/android?handoff=synthetic');
});
