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

// Use only the outbound native events. No foreign script on the staff origin,
// no iframe exception, and no inbound event can trigger an admin operation.
// https://core.telegram.org/api/web-events
export let telegramSession = false;

export function prepareTelegram() {
  if (!/^\/telegram\/?$/i.test(window.location.pathname)) return;
  telegramSession = true;
  const { search, hash } = window.location;
  window.history.replaceState(null, '', telegramEntry(search, hash));
  const host = window as Window & {
    TelegramWebviewProxy?: { postEvent: (type: string, data: string) => void };
    external: { notify?: (message: string) => void };
  };
  for (const eventType of ['web_app_ready', 'web_app_expand']) {
    try {
      if (host.TelegramWebviewProxy) host.TelegramWebviewProxy.postEvent(eventType, '{}');
      else host.external?.notify?.(JSON.stringify({ eventType, eventData: {} }));
    } catch { /* Queue also works in a normal browser without a bridge. */ }
  }
}
