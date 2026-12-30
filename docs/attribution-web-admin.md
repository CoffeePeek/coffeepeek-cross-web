# Атрибуция: веб и админка

Дата: 27 ноября 2026. [Общий серверный контракт v1](https://github.com/CoffeePeek/coffeepeek-backend/blob/6bcc048f950542489a32d44bad072de40034d0c5/docs/ATTRIBUTION-CONTRACT.md). База веб-репозитория: `840c5695dd460ad38648d64e4c0020c848c443a6`.

## Поведение веба

- `cp_link` читается до BrowserRouter/auth redirect и удаляется из URL. Public code остаётся функциональным контекстом. Production `/l/:code` проксируется на Gateway; SPA имеет fallback resolver с проверкой локального назначения без query/hash.
- Touch создаётся после успешной загрузки фактического назначения при видимой странице, согласии браузера, проверенной настройке текущего аккаунта и серверной capability. SSR, preload, ошибка карточки и повторный render не считаются переходом. Неизвестная настройка закрывает сбор.
- UTM передаются как ограниченные нормализованные коды, referrer — только HTTP(S) origin; закрытые пути маскируются. Coarse OS/browser/device type определяет браузер. Hardware ID и raw User-Agent не передаются.
- Observer/receipt хранятся в sessionStorage текущей вкладки с серверным expiry. Durable очереди событий нет. Повтор в памяти сохраняет observation/idempotency key. Вход выполняет SDK identify по внутреннему ID и claim receipt с аккаунтом только из JWT. На время проверки логина guest SDK ID сохраняется; logout/смена аккаунта закрывают прежний observer. Поздний SDK-ready сигнал не теряется при завершении асинхронной обработки.
- Отзыв немедленно запрещает capture и удаляет receipt. DELETE observer идёт без Bearer/cookies. После сетевой ошибки остаётся только credential управляющего отзыва, максимум на семь дней, с повтором на foreground/online. Reset SDK не удаляет принятую облачную историю.
- Экран приватности показывает браузерное согласие и серверную настройку аккаунта отдельно. Включение аккаунтной настройки не принимает браузерное согласие. Выключение аккаунта локально останавливает браузерный сбор до подтверждения записи.
- Кнопки шеринга кофеен (desktop/mobile), кофе, обжарщика, профиля, чекина и приложения создают персональную функциональную ссылку для вошедшего пользователя. Гость получает canonical URL. Ошибка API сохраняет canonical fallback, отмена системного share не считается завершением. Unlisted/private коллекции сохраняют прежний механизм.
- Download intent получает public code; разрешённый receipt добавляется только при действующем контексте. Сбой API сохраняет стабильный `/download/android|ios|apk`. `/download/auto` переносит только явный handoff. Intent/клик магазина не являются установкой.

Новый клиентский `share_action_completed` использует event schema 2, attribution schema/model 1 и включённую capability. Существующие события сохраняют schema 1 и имена. Новые API не создают `api_request_completed` о собственной доставке. Observer headers и тела attribution/share requests редактируются в журнале; attribution transport использует no-referrer. Серверные `link_opened`, `acquisition_touch_observed`, `attribution_attached` клиентом не дублируются.

## Админка

Admin-only `/acquisition`: профили источников, кампании, маркетинговые ссылки и пользовательские рекомендации, фильтры и серверная пагинация. Source/medium/placement берутся из backend options. Повтор создания того же тела сохраняет Idempotency-Key; после успешной операции новый явный submit получает новый ключ. Строгий union назначения исключает скрытые поля других вариантов.

Доступны public URL/canonical destination, состояние и срок, копирование, rename, архив, tracking toggle и терминальный revoke с подтверждением. PATCH передаёт revision через If-Match; 412 показывает конфликт и обновляет список. Источник и назначение существующей ссылки не редактируются. Reporting flag показывает недоступность статистики; отсутствующие метрики не заменяются нулями.

Вёрстка сохраняет компоненты и токены админки: Manrope, primary `#EAB308`, фон `#FAFAF9`, белая поверхность, текст `#1C1917`, muted `#78716C`, dark surface `#2D241F`. Реестр и короткие формы помогают различать размещения; неподключённых отчётных карточек нет. Browser gate проверяет desktop 1440px и mobile 390px без горизонтального overflow.

## Проверки

Штатные проверки каждой app: `npm run typecheck`, `npm run build`, Jest. Для Windows с путём `.codex` используется относительный glob: `node node_modules/jest/bin/jest.js --runInBand --testMatch '**/tests/**/*.test.ts'`.

Browser gate: из `coffee-peek-admin` выполнить `npm run test:attribution` при работающих Vite 5173/5174. При необходимости установить `PLAYWRIGHT_CHANNEL=msedge`; `ATTRIBUTION_WEB_ONLY=true` оставляет только веб. Для веба нужны исключительно тестовые `VITE_POSTHOG_KEY=phc_coffeepeek_local_test_only`, `VITE_POSTHOG_ENABLE_DEV=true`, `VITE_POSTHOG_HOST=http://127.0.0.1:5173/test-posthog`. Gate перехватывает backend/SDK requests и запрещает внешние запросы веба; реальные аккаунты и PostHog cloud не используются. Скриншоты: `coffee-peek-admin/test-results/attribution/`.

Проверяются создание профиля/кампании/ссылки, один key после временного 503, If-Match/412, desktop/mobile; отсутствие сбора до согласия, один tracked entry, реальные SDK identities, login claim, capability-only revoke и настройка аккаунта.

Итог локального прогона: web — 543 теста в 75 suites; admin — 146 тестов в 25 suites, без ошибок. Typecheck и production build обоих приложений успешны. Browser gate прошёл в Edge на синтетическом API, включая запрет Admin-only запросов для Moderator, UTM и origin поиска Google. Build сообщает существующее предупреждение о крупных bundle chunks. Gitleaks staged patch: новых секретов нет.

### Регрессия внешнего входа через каталог

`npm run test:attribution:catalog` из `coffee-peek-admin` при работающем Vite для web с теми же тестовыми `VITE_POSTHOG_*`, что и выше. Проверяет новый браузер, явное согласие, посещение `/cities/minsk` с Threads UTM → карточку кофейни, повторный вход через Instagram с прежним SDK ID/observer, отсутствие повторного Touch при внутренней навигации и при ошибке загрузки каталога, приоритет `cp_link` перед UTM. Все запросы backend/SDK перехватываются, внешние запросы запрещены. При необходимости указать `PLAYWRIGHT_EXECUTABLE_PATH` установленного Chromium; без него используется штатный Playwright. До исправления Touch впервые создавался на карточке и не содержал UTM каталога. Нормализованный Entry фиксируется в памяти только после разрешения и успешной готовности назначения, чтобы поздняя готовность SDK или повтор запроса не заменяли его URL внутренней навигации. Отзыв и смена аккаунта очищают его, правила backend firstKnown/lastNonDirect и фильтрация raw UTM в SDK остаются неизменными.

## Rollout и откат

На момент проверки backend CI/CD для `6bcc048f` успешно завершился; production capabilities отвечают 200 с `analyticsEnabled=false`. Это не подтверждение cloud ingestion. Реальных токенов в изменении нет.

Порядок: миграции/версии Gateway+Account+Shops → staging с server ingestion token/host и включёнными collection/delivery → preview обоих клиентов с нужным project token/region → link/UTM/search/claim/revoke/download smoke → подтверждение конкретного event UUID в ожидаемом PostHog project → включение проверенной конфигурации production. Android/iOS installation/recovery, store aggregates и канонические business-conversion adapters — отдельные этапы; браузерный gate не подтверждает мобильные сборки.

Rollback: выключить `ATTRIBUTION_ANALYTICS_ENABLED` и `ATTRIBUTION_DELIVERY_ENABLED` штатной конфигурацией Shops, сохранив retention. Вернуть предыдущий frontend штатным redeploy/revert. Не удалять таблицы или уже выданные функциональные ссылки; downgrade миграций для остановки сбора не нужен. Проверить capabilities=false, открытие ссылок/скачивание и отсутствие новых pending observations.

## Production-проверка 27.11.2026

Web/admin PR #43 опубликован как 8aa7585f. Vercel production-конфигурация исправлена на VITE_POSTHOG_KEY/VITE_POSTHOG_HOST для проекта 306763; значение ключа в источники не добавлено. Production bundle сверён по SHA-256 конфигурации без вывода ключа; AASA содержит /l/*. Сервер collection/delivery включён, retention=true и Shops healthy; backend image остался sha-6bcc048f.

Первая явно разрешённая гостевая проверка в отдельном пустом Edge-контексте 1280x900 остановилась на «Не удалось завершить вход». Cookie refresh у нового посетителя возвращает HTTP 400 с message=Refresh token is required; это подтверждено также запросом без cookie. До Touch или PostHog capture проверка не дошла. Этот исход сохраняется как найденный production blocker, а не успешный ingestion smoke.

Исправление распознаёт только этот конкретный ответ 400 как отсутствие сессии, сохраняя error для остальных 400/429/5xx и malformed response. После асинхронного чтения тела повторно проверяется token revision: старый ответ не может закрыть более новый вход. Проверено 552 Jest tests в 76 suites, 73 SSR tests, оба TypeScript project checks и production build. Новых зависимостей и UI-изменений нет; реальные аккаунты/настройки согласия не менялись. Browser opt-in был принят только в разрешённом диагностическом контексте. Повторная проверка доставки по UUID после выпуска исправления ещё требуется.

Контрольный Touch 01a21e8e-be04-7180-8cc8-c6cf45b56a74 принят production API (201), UUID 01a21e8e-be28-7b87-b1fa-8ba9e7629387 найден в PostHog 306763 в 19:50:01 UTC. Это диагностическое событие разрешённой проверки, не бизнес-привлечение; его исключают по event_id/UUID из бизнес-расчётов. Guest/web/windows/edge и действительная SDK identity подтвердились. Источник оказался unknown: начальное ожидание первого согласия ошибочно выставляло suppressExternal, как настоящий отказ. Первое включение теперь сохраняет текущие UTM/referrer; явный отказ, ранее отозванное разрешение и переключение аккаунта по-прежнему подавляют старый источник. Сохранённый declined обрабатывается явно при mount. Тест старого declined-сценария использует явный withdraw и сохраняет прежние assertions; добавлены регрессии неизвестного начального разрешения и утраты ранее выданного. 554 Jest tests, 73 SSR tests, TypeScript checks и build прошли.
