# Telegram moderation entry point

1. Deploy **coffee-peek-admin** to its existing HTTPS origin first. Check
   `https://<admin-host>/telegram` with a staff account. A fresh WebView needs
   the **CoffeePeek email and password**, not a Telegram account or Google popup.
2. In [@BotFather](https://t.me/BotFather), select the existing staff bot,
   configure its menu button (`/setmenubutton`) with label **Модерация** and URL
   `https://<admin-host>/telegram`. Only use a global menu on a staff-only bot:
   on a shared bot prefer private inline web_app buttons for staff instead.
3. For an optional named Mini App, use `/newapp` for the same bot and URL.
   Test `https://t.me/<bot_username>/<short_name>?startapp=change_<guid>`.
   Confirm the actual shop/menu before acting. No bot token goes into this app.
4. Verify on Telegram iOS and Android: open a private notification, sign in,
   compare a known pending request, return to the queue, switch theme, log out.
   Use authorized test data before confirming a real decision.

## Link contract

- Private bot chat: HTTPS inline web_app URL `/telegram?request=<guid>`
  (shop change), `?shop=<guid>` or `?roaster=<guid>` (moderation submission,
  **not** a published entity). Direct-link start parameters: `change_<guid>`,
  `shop_<guid>`, `roaster_<guid>`.
- `?queue=shop-reports`, `?queue=check-ins`, `?queue=check-in-reports` (last
  admin-only) open existing queues, not individual reports. The corresponding
  queue name alone is also a start parameter.
- In groups use an ordinary HTTPS link, not an inline web_app button.
  Telegram Web iframes remain deliberately blocked by the admin site's CSP
  and X-Frame-Options. Use **Open in browser** on the ordinary HTTPS link.
- Launch inputs only select a screen. Telegram data is discarded before login;
  it cannot grant access, select a role, or submit a decision. Native clients
  receive ready/expand events; no remote SDK or bot credentials are needed.
- The compact view reuses the staff APIs, roles, proposal preview and shelf
  review. The grid icon opens the full admin panel. Other queues use their
  existing staff layouts. Restricted or missing lookups do not grant more access.
- Menu price correction only appears for a pending request with a server-issued
  menuReviewToken. It submits changed Present items to PUT
  `/api/ShopChangeRequests/{id}/approve-menu`. Acceptance is a moderation decision,
  not proof the shop applied it. On conflict/unknown outcome reload before deciding;
  never approve the uncorrected submission as a fallback.

Local check: run Vite at 127.0.0.1:5174, then `node scripts/verify-telegram.mjs`
(Playwright Chromium, or set CHROMIUM_PATH). This uses isolated API fixtures
and a stub native bridge, not Telegram or a production account.

References: [Mini Apps](https://core.telegram.org/bots/webapps),
[native web events](https://core.telegram.org/api/web-events),
[inline keyboard rules](https://core.telegram.org/bots/api#inlinekeyboardbutton).
