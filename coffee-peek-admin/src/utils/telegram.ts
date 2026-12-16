// Treat all launch data as untrusted navigation, never as credentials.
// https://core.telegram.org/bots/webapps#direct-link-mini-apps
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const queues = ['shop-reports', 'check-ins', 'check-in-reports'];
type Destination = { request?: string; redirect?: string; invalid?: boolean };

export function telegramDestination(search: string): Destination {
  const params = new URLSearchParams(search);
  const routes = ['request', 'shop', 'roaster', 'queue', 'tgWebAppStartParam']
    .flatMap(key => params.getAll(key).map(value => [key, value]));
  if (!routes.length) return {};
  if (routes.length !== 1) return { invalid: true };
  let [[key, value]] = routes;
  if (key === 'tgWebAppStartParam') {
    if (queues.includes(value)) key = 'queue';
    else {
      const match = /^(change|shop|roaster)_(.+)$/.exec(value);
      if (!match) return { invalid: true };
      key = match[1] === 'change' ? 'request' : match[1];
      value = match[2];
    }
  }
  if (key === 'queue') return queues.includes(value) ? { redirect: '/' + value } : { invalid: true };
  if (!idPattern.test(value)) return { invalid: true };
  if (key === 'request') return { request: value };
  return { redirect: '/' + (key === 'shop' ? 'shops' : 'roasters') + '/' + value };
}

// Strip Telegram's signed hash and unrelated parameters *before* React Router
// records the return location for /login. No initData or bot secrets are used.
export function telegramEntry(search: string, hash: string): string {
  const query = new URLSearchParams(search);
  const start = new URLSearchParams(hash.slice(1)).get('tgWebAppStartParam');
  if (start && !query.has('tgWebAppStartParam')) query.set('tgWebAppStartParam', start);
  const target = telegramDestination(query.toString());
  if (target.invalid) return '/telegram?request=invalid';
  if (target.request) return '/telegram?request=' + target.request;
  if (target.redirect) {
    const [, path, id] = target.redirect.split('/');
    return '/telegram?' + (id ? path.slice(0, -1) + '=' + id : 'queue=' + path);
  }
  return '/telegram';
}

// A Mini App can start on /, /dashboard or an existing staff route.
// These values select layout only. They are never used for identity or permissions.
const launchKeys = ['tgWebAppData', 'tgWebAppPlatform', 'tgWebAppVersion', 'tgWebAppThemeParams',
  'tgWebAppStartParam', 'tgWebAppBotInline', 'tgWebAppFullscreen', 'tgWebAppShowSettings'];

export function telegramLaunch(pathname: string, search: string, hash: string, nativeBridge: boolean) {
  if (/^\/telegram\/?$/i.test(pathname)) return telegramEntry(search, hash);

  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.slice(1));
  const hasLaunchData = (params: URLSearchParams) =>
    params.has('tgWebAppData') || (params.has('tgWebAppPlatform') && params.has('tgWebAppVersion'));
  if (!nativeBridge && !hasLaunchData(query) && !hasLaunchData(fragment)) return null;

  const start = query.get('tgWebAppStartParam') ?? fragment.get('tgWebAppStartParam');
  if (start) {
    const target = new URLSearchParams({ tgWebAppStartParam: start }).toString();
    if (!telegramDestination(target).invalid) return telegramEntry(target, '');
  }
  for (const key of launchKeys) query.delete(key);
  const queryString = query.toString();
  const cleanHash = launchKeys.some(key => fragment.has(key)) ? '' : hash;
  return pathname + (queryString ? '?' + queryString : '') + cleanHash;
}

// Use only the outbound native events. No foreign script on the staff origin,
// no iframe exception, and no inbound event can trigger an admin operation.
// https://core.telegram.org/api/web-events
export let telegramSession = false;

export function prepareTelegram() {
  const host = window as Window & {
    TelegramWebviewProxy?: { postEvent: (type: string, data: string) => void };
    external: { notify?: (message: string) => void };
  };
  const { pathname, search, hash } = window.location;
  const entry = telegramLaunch(pathname, search, hash, typeof host.TelegramWebviewProxy?.postEvent === 'function');
  let stored = false;
  try {
    if (entry) window.sessionStorage.setItem('coffeepeek-admin:telegram-ui', '1');
    stored = window.sessionStorage.getItem('coffeepeek-admin:telegram-ui') === '1';
  } catch { /* The entry screen still works with storage disabled. */ }
  telegramSession = entry !== null || stored;
  if (!telegramSession) return;

  const root = document.documentElement;
  root.dataset.adminTelegram = '';
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1.0, viewport-fit=cover');
  const viewport = window.visualViewport;
  const syncViewport = () => {
    root.style.setProperty('--admin-telegram-viewport-height', `${Math.round(viewport?.height ?? window.innerHeight)}px`);
    root.style.setProperty('--admin-telegram-viewport-bottom', `${Math.max(0, Math.round(window.innerHeight - (viewport ? viewport.height + viewport.offsetTop : window.innerHeight)))}px`);
    const editing = document.activeElement?.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]');
    root.toggleAttribute('data-admin-keyboard', Boolean(editing && window.innerHeight - (viewport?.height ?? window.innerHeight) > 120));
  };
  syncViewport();
  viewport?.addEventListener('resize', syncViewport);
  viewport?.addEventListener('scroll', syncViewport);
  window.addEventListener('resize', syncViewport);
  document.addEventListener('focusin', syncViewport);
  document.addEventListener('focusout', () => window.requestAnimationFrame(syncViewport));
  if (!entry) return;
  if (entry !== pathname + search + hash) window.history.replaceState(null, '', entry);
  for (const eventType of ['web_app_ready', 'web_app_expand']) {
    try {
      if (host.TelegramWebviewProxy) host.TelegramWebviewProxy.postEvent(eventType, '{}');
      else host.external?.notify?.(JSON.stringify({ eventType, eventData: {} }));
    } catch { /* Queue also works in a normal browser without a bridge. */ }
  }
}
