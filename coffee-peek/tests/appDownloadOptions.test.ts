jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));
jest.mock('../src/hooks/queries/useMobileAppDownloads', () => ({ useMobileAppDownloads: jest.fn() }));
jest.mock('../src/lib/analytics', () => ({ captureAnalyticsEvent: jest.fn() }));
jest.mock('../src/lib/attribution', () => ({ attributedDownloadPath: jest.fn() }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import AppDownloadOptions from '../src/components/mobile-app/AppDownloadOptions';
import { useMobileAppDownloads } from '../src/hooks/queries/useMobileAppDownloads';

const config = {
  android: { googlePlay: { available: true, url: 'https://play.google.com/store/apps/details?id=by.coffeepeek' }, apk: { available: true, url: 'https://api.example/app.apk' } },
  ios: { appStore: { available: true, url: 'https://apps.apple.com/app/example' } },
};
const render = (layout: 'inline' | 'dialog' = 'dialog') => renderToStaticMarkup(React.createElement(AppDownloadOptions, { layout }));
beforeEach(() => {
  jest.mocked(useMobileAppDownloads).mockReturnValue({ data: config, isLoading: false, isError: false, refetch: jest.fn() } as never);
});

test.each(['inline', 'dialog'] as const)('%s offers all three current channels through the download gateway', layout => {
  const html = render(layout);
  for (const href of ['/download/android', '/download/ios', '/download/apk']) expect(html).toContain(`href="${href}"`);
  expect(html).not.toContain('href="https://');
  expect(html).not.toContain('aria-disabled="true"');
  expect(html.indexOf('Скачать в Google Play')).toBeLessThan(html.indexOf('Скачать в App Store'));
  expect(html.indexOf('Скачать в App Store')).toBeLessThan(html.indexOf('Скачать APK'));
});

test('a disabled channel or missing release URL keeps its slot without exposing a broken download', () => {
  jest.mocked(useMobileAppDownloads).mockReturnValue({ data: {
    android: { googlePlay: { available: false, url: 'https://play.google.com/example' }, apk: { available: true, url: null } },
    ios: { appStore: { available: true, url: 'https://apps.apple.com/app/example' } },
  }, isLoading: false, isError: false } as never);
  const html = render();
  expect(html).toContain('href="/download/ios"');
  expect(html).not.toContain('href="/download/android"');
  expect(html).not.toContain('href="/download/apk"');
  expect(html.match(/aria-disabled="true"/g)).toHaveLength(2);
  expect(html).toContain('Google Play — пока недоступно');
  expect(html).toContain('APK — пока недоступно');
});

test('a failed availability read never enables stale channels and offers a retry', () => {
  jest.mocked(useMobileAppDownloads).mockReturnValue({ data: config, isLoading: false, isError: true, refetch: jest.fn() } as never);
  const html = render();
  expect(html).toContain('Не удалось загрузить способы установки.');
  expect(html).toContain('Попробовать ещё раз');
  expect(html.match(/aria-disabled="true"/g)).toHaveLength(3);
  expect(html).not.toMatch(/href="\/download\//);
});

test('pending availability keeps three disabled choices and an accessible loading status', () => {
  jest.mocked(useMobileAppDownloads).mockReturnValue({ data: undefined, isLoading: true, isError: false } as never);
  const html = render();
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain('role="status"');
  expect(html.match(/aria-disabled="true"/g)).toHaveLength(3);
  expect(html).not.toMatch(/href="\/download\//);
});
