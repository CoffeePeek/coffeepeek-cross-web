# CoffeePeek Admin — действующие контракты API

Обновлено 4 октября 2026 после сверки с CoffeePeek-NET и исправления связок клиента. Это описание подключённого API, а не список отсутствующих возможностей. Полный исходный реестр маршрутов и потребителей сохранён в `../../docs/API-ENDPOINTS-2026-10-04.csv`; результаты исправлений — в `../../docs/API-IMPLEMENTATION-2026-10-04.md`.

## Кофейные волны — 7 декабря 2026

Поле `coffeeWave` хранит утверждённую классификацию кофейни: целое число `1`, `2`, `3`, `4` или `null`, если волна не указана. Значение `0` и строки не используются. Волна независима от `type`, тегов и наличия собственной обжарки; автоматически вычислять её из этих полей нельзя.

`coffeeWave` возвращается в полных данных и карточках опубликованных кофеен, административных списках/деталях и данных заявки на модерации. Публичный клиент показывает подпись волны только для заполненного значения. При публикации новой кофейни значение переносится из заявки.

Административные редакторы опубликованной кофейни и заявки позволяют выбрать любую из четырёх волн или «Не указана». В существующем PUT изменение задаётся числом, явное `null` очищает поле; отсутствие свойства сохраняет прежнее значение. Редактирование опубликованного профиля сохраняет действующую проверку `If-Match`/ревизии. Обычные пользователи и владельцы не получают права изменять административную классификацию.

Фильтр по одной волне применяется на сервере до подсчёта результатов, сортировки и пагинации:

- `GET /api/admin/shops?coffeeWave=3` — опубликованные кофейни в административном каталоге.
- `GET /api/ModerationShops?coffeeWave=3` — заявки на модерации.
- `POST /api/v1/coffee-shops/search` — JSON `{"filters":{"coffeeWave":3},"page":1,"pageSize":20}`.
- `POST /api/v1/coffee-shops/map` — `filters.coffeeWave=3` в JSON вместе с действующими полями `bounds` и `zoom`.
- `GET /api/Map` — `coffeeWave=3` вместе с `minLat`, `minLon`, `maxLat`, `maxLon`, `zoom`.

Без фильтра выбираются все волны, включая неизвестную. С фильтром `3` записи с `coffeeWave=null` не подходят. Пустое поле интерфейса убирает параметр; значения вне диапазона отклоняются с HTTP 400. Ограниченный legacy-список `GET /api/CoffeeShops` по-прежнему не принимает расширенные фильтры: для них используется Discovery search.

Начальное заполнение основано на утверждённых пользователем 248 строках исследования: 68 значений второй и 180 третьей волны. 130 неопределённых строк не получают значения. Миграция сопоставляет точный публичный slug и заполняет только пустую волну, сохраняя последующие ручные решения; отсутствующие в конкретной базе кофейни не создаются.

Для работы нужны обновлённые Shops и Moderation с соответствующими миграциями. Изменения клиента сами по себе не заполняют production-базу.

## Массовые уведомления — 19 ноября 2026

В разделе «Система → Уведомления» можно выбрать одного пользователя или всех пользователей.
Для рассылки доступны число получателей, предпросмотр, подтверждение текста и история последних 20 рассылок.

- `GET /api/admin/notifications/broadcasts/audience` → `{users, pushUsers}`.
- `GET /api/admin/notifications/broadcasts` → массив `{id, title, body, createdAtUtc, expiresAtUtc, completedAtUtc, totalUsers, queuedUsers}`.
- `PUT /api/admin/notifications/broadcasts/{id}` с `{title, body}` → 202 и объект рассылки.

Требуется Admin. Заголовок — до 120 символов, текст — до 500. При повторе после сетевой ошибки
клиент сохраняет исходные UUID и текст: сервер не создаёт вторую рассылку. Воркеры продолжают
подготовку порциями после перезапуска. `queuedUsers` считает записи в приложении; доставка push
зависит от устройств и настроек пользователя. Новые после начала рассылки, заблокированные и
удалённые аккаунты исключены. Подготовка ограничена одними сутками.
Перед запуском нового Account нужно применить миграцию `AddNotificationBroadcasts`.

## Статистика дашборда — 29 октября 2026

`GET /api/admin/stats/overview` возвращает раздельные `googleUsers`, `appleUsers`,
`emailUsers`, `otherAuthUsers`: сумма равна `totalUsers`. Подтверждённая почта
(`emailConfirmedUsers`) остаётся отдельным признаком. Google больше не включает Apple.

Поле `retention` содержит `asOfDateUtc` (YYYY-MM-DD), `d1`, `d7`, `d30`,
`afterRegistration`. Каждый показатель: `{eligibleUsers, returnedUsers, ratePercent}`.
Retention Dn — уникальные пользователи с входом/обновлением сессии ровно на n-й
календарный день UTC после регистрации. В знаменателе только регистрации, для
которых этот день полностью завершился. `afterRegistration` — возврат в любой
последующий день после дня регистрации. Все показатели заканчивают наблюдение
на начале `asOfDateUtc`: сегодняшняя активность не включается. При пустом
знаменателе процент `null`, при отсутствии возвратов в зрелой когорте — `0`.
Используется вся сохранённая история аккаунтов и сессий; это не аналитика всех
открытий приложения. Удаление истории меняет исторические показатели.

`GET /api/admin/stats/shops/insights` возвращает `coverage`:
`{totalShops, averageCompletenessPercent, shopsWithCheckIns, shopsWithoutCheckIns}`.
Средняя заполненность — среднее существующего балла карточки 0–100, `null` для
пустого каталога. Охват считает кофейни с хотя бы одним публичным одобренным
неудалённым чекином в актуальной ревизии за всё время. Домашние чекины не входят.
Популяция — все кофейни, включая скрытые и закрытые; у скрытых публичного охвата нет.

Показатели доступны Admin и Moderator. Старый backend без новых полей отображается
как «Данные недоступны», не как нулевая статистика. Переключатель 7/30/90 дней
меняет только графики динамики, а не retention или охват за всё время.

## Статистика пользователей — 8 декабря 2026

Раздел «Пользователи» показывает отдельные показатели за всё время, календарную неделю или календарный месяц. Неделя начинается в понедельник; границы периодов рассчитываются в `Europe/Minsk`. Рейтинг активности, баллы, места и географическое подтверждение для зачёта чекинов удалены.

`GET /api/admin/users` сохраняет параметры `page`, `pageSize`, `search`, `role`, `activity` и добавляет:

- `period=all|week|month` — по умолчанию `all`.
- `date=YYYY-MM-DD` — необязательный день внутри календарного периода.
- `sortBy=createdAtUtc|homeCheckIns|shopCheckIns|addedShops|addedRoasters|edits` — по умолчанию `createdAtUtc`.
- `sortDirection=asc|desc` — по умолчанию `desc`.

Каждая строка содержит `activity: {homeCheckIns,shopCheckIns,addedShops,addedRoasters,edits}`. Ответ также передаёт границы периода и время среза. Фильтры и сортировка применяются ко всем подходящим пользователям до пагинации, с устойчивым дополнительным ключом ID. Пользователи без действий сохраняются в выдаче с нулевыми показателями. Ошибка сервиса статистики возвращается как ошибка, а не как набор нулей.

Домашние чекины и посещения кофеен считаются по серверной дате создания `CreatedAtUtc` среди неудалённых записей независимо от приватности, состояния модерации и прежнего геозачёта. Это статистика создания чекинов: редактируемые дата посещения и дата домашнего приготовления не меняют период счётчика. Добавления кофеен и обжарщиков относятся к дате создания опубликованной записи. Авторство обжарщика определяется отдельной уникальной записью о вкладе; её позднее зачисление или восстановление не переносит старую публикацию в текущую неделю или месяц. Правки — применённые предложения изменений кофеен, считаются один раз и относятся к автору предложения, а не к модератору.

Данные доступны в административном списке Admin и Moderator. Личные домашние чекины не добавляются в публичные ленты этим изменением. Обычная модерация публикаций и лайки `helpful` работают отдельно. Старый `/api/v1/leaderboard` и ручные решения `countsForLeaderboard`/`leaderboardReason` больше не являются действующим API. Исторические записи аудита сохраняются для чтения.

## Транспорт и авторизация

Все запросы приложения проходят через `src/api/core/httpClient.ts`. В development используется same-origin `/backend` с Vite proxy; production читает `VITE_API_URL`. Access token хранится в памяти, refresh cookie — HttpOnly. Refresh выполняется interceptor; ручная обёртка refresh не нужна.

| Метод | Путь | Назначение |
|---|---|---|
| POST | `/api/tokens` | Вход: JSON `{email,password}` |
| POST | `/api/tokens/google/login` | Google-вход: JSON `{idToken}` из Google Identity Services; access token в ответе, refresh cookie — HttpOnly |
| PUT | `/api/tokens` | Refresh cookie → новый access token |
| DELETE | `/api/tokens` | Завершение текущей сессии |
| SignalR | `/realtime/session` | Уведомления об отзыве сессии |

Policy `Moderator` включает Moderator и Admin. Policy `Admin` разрешает только Admin. Owner API требует владельца и проверяет принадлежность кофейни. Gateway и контроллеры проверяют права независимо; наличие кнопки в интерфейсе не заменяет серверную проверку.

На экране входа нет регистрации; Google-вход дополняет email/пароль и использует ту же проверку ролей Admin/Moderator/Owner. Сессия аккаунта без доступа к панели отзывается. Общий серверный Google endpoint по-прежнему может создать новый обычный аккаунт; отдельный запрет регистрации в API не вводится. ID token передаётся только в теле запроса без Bearer-заголовка; полученный access token хранится в памяти.

Кнопка Google появляется при заданном `VITE_GOOGLE_CLIENT_ID` (OAuth client типа Web application). Для локальной разработки и production нужно добавить соответствующие origin админки в Authorized JavaScript origins этого клиента в Google Cloud; backend должен принимать его audience. Используется официальная кнопка Google с popup-входом, без автоматического входа и One Tap. Если Google недоступен, остаётся вход по паролю; загрузку кнопки можно повторить.

## Изменения поиска — 27 октября 2026

`POST /api/v1/discovery/search` удалён вместе с маршрутом Gateway, DTO и схемами OpenAPI. Основной поиск кофеен использует `POST /api/v1/coffee-shops/search`.

Публичный просмотр `/coffee-shops`, выбор кофейни для чекина и поиск на карте используют `POST /api/v1/coffee-shops/search`. Административный каталог `/published-shops` использует отдельный `GET /api/admin/shops`, а очередь `/shops` — `GET /api/ModerationShops`. Обычный публичный список передаёт `{filters, page, pageSize}` без `q` и `sort`, чтобы backend вернул рекомендации; также допустим явный `sort: "recommended"`. Текстовый поиск добавляет `q` без сортировки, сервер выбирает релевантность. Режим «Рядом» добавляет `filters.origin` и `sort: "distance_asc"`. В ответе `data.items` и пагинация; адрес карточки — `addressLine`, фото — `coverPhoto`, публичный адрес — `address`.

## Фильтры и сортировка административных списков кофеен

Оба административных GET принимают плоские query-параметры. Сервер применяет фильтры, считает `totalItems`, сортирует весь результат со стабильным дополнительным ключом ID и только затем выбирает страницу. Фронтенд сохраняет порядок ответа и не пересортировывает страницу. Фильтры, поиск, сортировка и страница сохраняются в URL; изменение критериев сбрасывает страницу на первую.

| Параметры | Значение |
|---|---|
| `page`, `pageSize`, `search` | Страница от 1, размер 1–100, название или адрес до 100 символов |
| `status` | Для опубликованных: `Active`, `TemporarilyClosed`, `PermanentlyClosed`; для заявок: `Pending`, `Approved`, `Rejected` |
| `cityId` | Административный UUID города |
| `type`, `priceRange` | `Specialty` / `CoffeeBar` / `Cafe`; `Cheap` / `Moderate` / `Expensive` |
| `equipmentIds`, `beanIds`, `roasterIds`, `brewMethodIds` | Повторяющиеся query-ключи с UUID, до 30 значений в группе; любое совпадение внутри группы, группы объединяются через AND |
| `isOpen`, `isNew`, `hasPhotos` | Опциональные `true`/`false`; отсутствие означает все. У опубликованных `isNew` — сохранённая модераторская отметка «Новая», у заявок — создание за последние 30 дней. Для действующих кофеен неизвестное расписание не считается закрытым |
| `minCompleteness` | Целый минимальный процент заполненности 0–100 |
| `latitude`, `longitude`, `radiusKm` | Координаты передаются парой; широта −90…90, долгота −180…180, радиус >0 и ≤100 км. Радиус требует координат |
| `sortBy`, `sortDirection` | Поле из списка ниже и `asc`/`desc`; по умолчанию `createdAtUtc desc`. Расстояние требует координат; строки без координат остаются последними в обоих направлениях |

**Создание:** POST /api/admin/shops (только Admin, форма /published-shops/new). Тело как у обновления, обязательны name, priceRange, location с cityId, address, latitude и longitude. Дополнительно type, coffeeWave (1–4 или null), tagIds и isHidden. Форма по умолчанию создаёт скрытую карточку. 201: объект опубликованной кофейни; 409: дубликат. Фото, меню, полка и управление доступны по полученному ID.

Дополнительно опубликованные кофейни принимают `tagIds` (до 30 UUID, все выбранные теги), `minRating` (0–5), `isHidden`, `visitedOnly`, `favoritesOnly`. Персональные фильтры относятся к текущему авторизованному пользователю; его ID сервер получает из контекста, а не из query-параметров. Избранное включает прямые отметки и кофейни из собственных действующих подборок, в том числе приватных. Чужие и отозванные подборки не учитываются. Административный каталог по умолчанию включает закрытые и скрытые кофейни. У заявок до публикации нет рейтинга, тегов опубликованной кофейни или персональных отметок, поэтому эти контролы в очереди отсутствуют.

Поля сортировки опубликованных: `name`, `coffeeFocus`, `dataCompletenessScore`, `status`, `createdAtUtc`, `rating`, `distance`. Для заявок: `name`, `address`, `description`, `dataCompletenessScore`, `status`, `createdAtUtc`, `distance`. Пустые/неизвестные поля сортировки и некорректные диапазоны возвращают 400. В `ModerationShopDto` добавлено `createdAtUtc` для отображения даты.

Для новых возможностей требуется соответствующая версия API обоих сервисов — Shops и Moderation. Старые серверы не поддерживают новые фильтры и глобальную сортировку.

## Публичные адреса и административные ID

У кофейни, обжарщика и пользователя публичный адрес использует **slug**. Публичные чтения по UUID не поддерживаются. Административные DTO используют **UUID**; ID заявок, фотографий и чекинов также остаются UUID.

| Метод | Путь | Данные / доступ |
|---|---|---|
| POST | `/api/v1/coffee-shops/search` | Публичный поиск; `{q?, filters, sort?, page, pageSize}` → `data.items`, `totalPages` |
| GET | `/api/CoffeeShops/{slug}` | Публичная карточка |
| GET | `/api/Map` | Публичная карта; bounds + zoom, `shops`, `clusters`, `zones`, `isTruncated` |
| GET | `/api/admin/users/{id}/profile` | Moderator: публичные сведения автора по UUID; без email/телефона |
| GET | `/api/admin/roasters/{id}` | Moderator: редактируемый DTO обжарщика по UUID, включая `cityId` |
| GET | `/api/admin/shops/{id}/public-address` | Moderator: UUID → адрес |
| GET | `/api/admin/shops/by-slug/{slug}/public-address` | Moderator: slug → UUID и актуальный адрес |

Два защищённых чтения адреса возвращают `data: {entityId,slug,canonicalPath,revision,isAlias}`. Поиск пользователя по UUID возвращает `userName`, `createdAtUtc`, `about`, `avatarUrl`, счётчики. Профиль не содержит `id`; UUID уже известен вызывающему коду. Отсутствующий/недоступный ресурс не даёт права конструировать публичную ссылку по UUID.

Публичная кофейня содержит `address: {slug,canonicalPath,revision,isAlias}`. Это метаданные адреса страницы. Уличный адрес находится в `location.address`. Адаптер `src/api/coffeeShops.ts` использует slug как ключ строки/маркера, `canonicalPath` для ссылки и `location.address` для текста. Карта админки запрашивает `zoom=14`, чтобы получить отдельные маркеры. Для скрытия/редактирования из публичной карточки сначала читается защищённый адрес и используется его `entityId`.

## Подключённые административные возможности

| Блок | Основные пути | Контракты |
|---|---|---|
| Модерация кофеен | `/api/ModerationShops`, `/{id}`, `/status` | Список с пагинацией/фильтрами, detail по UUID, JSON-редактирование заявки, approve/reject с комментарием |
| Модерация чекинов | `/api/v1/moderation/check-ins/current`, `/api/v1/moderation/check-ins/{submissionId}`, `/api/admin/check-ins/{checkInId}/removal` | Текущее состояние, снимок заявки и удаление с причиной для Moderator/Admin |
| Модерация обжарщиков | `/api/ModerationRoasters`, `/{id}`, `/status` | Список/detail, approve/reject |
| Предложения правок | `/api/ShopChangeRequests`, `/{id}`, `/{id}/status` | List/detail/решение; административный detail содержит сведения для модератора |
| Жалобы на данные | `/api/admin/shop-reports`, `/{id}/status` | Пагинация и решение |
| Жалобы на чекины | `/api/admin/check-in-reports`, `/{id}`, `/{id}/resolution` | Список, чекин для проверки, решение `{deleteCheckIn}`; конфликт состояния — 409 |
| Опубликованные кофейни | `/api/admin/shops`, `/{id}` | Список/detail/создание/обновление/удаление по UUID; Admin |
| Управление кофейней | `/api/admin/shops/{id}/visibility`, `/owner`, `/focus`, `/tags`, `/photos` | Видимость, владелец, профиль кофе, теги и фотографии; Admin |
| Меню | `/api/admin/shops/{id}/menu`, `/menu/photos`, `/menu/parse` | Чтение, изменение, загрузка фото, разбор меню; DELETE `/menu/photos` с `{photoIds: [UUID]}` удаляет только выбранные фото, сохраняя напитки и цены (Admin) |
| Справочники | `/api/admin/cities`, `/beans`, `/equipments`, `/roasters`, `/brew-methods`, `/shop-tags` | Административные UUID для редактирования/связей; публичные списки содержат slug и для этих форм не подходят |
| Кофейные зоны | `/api/admin/coffee-zones`, `/{id}`, `/membership`, `/candidates` | Редактирование, публикация, состав зоны |
| Пользователи | `/api/admin/users`, `/stats`, `/{id}/role`, `/block`, `/sessions` | Moderator/Admin: GET списка/поиска и статистики; только Admin: роли, блокировка, удаление и все операции с сессиями |
| Статистика | `/api/admin/stats/overview`, `/users/timeseries`, `/shops/timeseries`, `/shops/insights`, `/moderation/insights` | Moderator/Admin: GET всей сводки и подробной статистики |
| Audit log | `/api/admin/audit/moderation` | Кто принял решение и когда |
| Приложения | `/api/admin/v1/app-downloads` | Ссылки магазинов, Android releases, публикация релиза |
| Owner | `/api/owner/coffee-shops`, `/{id}`, `/{id}/photos` | Собственные кофейни владельца |

Таблица группирует ресурсы; методы и точные тела каждого запроса задаются соответствующим `src/api` и серверным контроллером. Не все backend-операции имеют экран в админке: например, backfill публичных адресов и каталог напитков. Отсутствие экрана не означает отсутствие API.

### Доступ к дашборду и пользователям

Контракты списка пользователей и статистики:
[AdminUserResponse](https://github.com/CoffeePeek/coffeepeek-backend/blob/main/CoffeePeek.Account.Application/Features/Admin/Users/AdminUserResponse.cs),
[GetAdminUsersHandler](https://github.com/CoffeePeek/coffeepeek-backend/blob/main/CoffeePeek.Account.Application/Features/Admin/Users/GetAdminUsersHandler.cs) и
[GetAdminUsersStatsResponse](https://github.com/CoffeePeek/coffeepeek-backend/blob/main/CoffeePeek.Account.Application/Features/Admin/Users/GetAdminUsersStatsResponse.cs).

GET `/api/admin/users` возвращает `data: {items,totalItems,totalPages,currentPage,pageSize,activityPeriod}`. Поля записи: `id`, `userName`, `email`, `createdAtUtc`, `about` (nullable), `avatarUrl` (nullable), `checkInCount`, `addedShopsCount`, `roles`, `isBlocked`, `lastActiveAtUtc` (nullable), `activity` с показателями выбранного периода (см. раздел «Статистика пользователей» выше). `lastActiveAtUtc` — время последнего входа или обновления сессии по истории выдачи refresh-токенов, включая истёкшие и отозванные. При отсутствии истории возвращается `null`. `isBlocked` вычисляется как `IsBlocked || IsSoftDelete`, поэтому список не позволяет отличить блокировку от мягкого удаления. «Доступен» в списке означает отсутствие этого флага; время последней активности отображается отдельно.

Опциональный параметр `activity` принимает `Last24Hours`, `Last7Days`, `Last30Days`, `OlderThan30Days` или `Unknown`. Периоды отсчитываются от текущего серверного времени. `Unknown` выбирает записи без истории сессий. Сервер объединяет фильтр с `search` и `role` до подсчёта количества записей и пагинации.

GET `/api/admin/users/stats` возвращает `totalUsers`, `activeUsers`, `blockedUsers`, `registeredToday`, `usersByRole`. Последнее поле — словарь количества пользователей по ролям; UI показывает его в фильтре ролей. Эти числа относятся ко всей базе и не меняются от поиска. Расширенная статистика дашборда не входит в этот ответ.

Страница показывает имя, email, роли, статус, счётчики, дату регистрации, время последней активности и первые две строки заполненного «О себе» на любой ширине; нажатие на имя открывает профиль с полным текстом, ID и точным временем регистрации. Действия Admin собраны в меню «⋯». Для Admin сессии загружаются по `/{id}/sessions` при открытии профиля. Действие «Сессии» в меню открывает тот же диалог на разделе «Устройства и сессии». В диалоге «Действует» означает, что сессия не отозвана и срок её действия ещё не истёк; отдельно показываются «Истекла», «Отозвана» и «Срок неизвестен». Это не признак присутствия пользователя онлайн. Подтверждение удаления описывает мягкое удаление аккаунта, как в `AdminUsersController`, без обещания полного физического удаления.

Moderator и Admin доступны все GET `/api/admin/stats/overview`, `/api/admin/stats/users/timeseries`, `/api/admin/stats/shops/timeseries`, `/api/admin/stats/shops/insights`, `/api/admin/stats/moderation/insights`, `/api/admin/users` и `/api/admin/users/stats`. Для модератора список пользователей доступен только для чтения: поиск, фильтры, пагинация и статистика.

Только Admin доступны PATCH `/api/admin/users/{id}/role`, PATCH `/api/admin/users/{id}/block`, DELETE `/api/admin/users/{id}`, GET `/api/admin/users/{id}/sessions`, DELETE `/api/admin/users/{id}/sessions/{sessionId}` и DELETE `/api/admin/users/{id}/sessions`. Интерфейс показывает действия с пользователями и раздел сессий только администратору. URL, HTTP-методы, заголовки пагинации прежние. Bearer-авторизация: отсутствующий или недействительный токен — 401; недостаточные права — 403.

### DAU по дням

GET `/api/admin/stats/users/timeseries?days=30` возвращает `data: { days, newUsers, dailyActiveUsers }`. Обе серии содержат `{ date: "YYYY-MM-DD", count: number }` за одинаковые последовательные дни UTC по возрастанию, включая сегодня. `days` по умолчанию 30, сервер ограничивает значение диапазоном 1–90; пустые дни заполнены нулями.

`dailyActiveUsers` — уникальные пользователи с входом или обновлением сессии за календарный день UTC. Повторные входы, устройства и обновления одного пользователя за день считаются один раз. Сегодняшняя точка неполная. Этот ряд отличается от `overview.dailyActiveUsers`, который считает последние 24 часа; админка показывает его отдельно от регистраций, без суммы за период. История зависит от сохранённых токенов и может уменьшаться при удалении токенов или аккаунтов. При ошибке запроса данные недоступны, а не равны нулю.

## Ссылки магазинов приложений

Сверено 7 октября 2026 с [UpdateStoreDownloadChannelRequest](https://github.com/CoffeePeek/coffeepeek-backend/blob/main/CoffeePeek.Contract/Dtos/AppDownloads/UpdateStoreDownloadChannelRequest.cs) и [AdminAppDownloadsController](https://github.com/CoffeePeek/coffeepeek-backend/blob/main/CoffeePeek.ShopsService/Controllers/AdminAppDownloadsController.cs).

PUT `/api/admin/v1/app-downloads/android/google-play` и PUT `/api/admin/v1/app-downloads/ios/app-store` принимают JSON `{url: string | null, enabled: boolean}`. Поле `externalUrl` относится к **ответу** (`androidGooglePlay.externalUrl`, `iosAppStore.externalUrl`); в запросе оно не задаёт URL.

При `enabled: true` URL обязателен. Непустая ссылка должна быть HTTPS, длиной до 2048 символов, с хостом `play.google.com` для Google Play или `apps.apple.com` для App Store. Отключение без ссылки: `{url: null, enabled: false}`. Нарушение этих правил возвращает HTTP 400 с `VALIDATION_FAILED`.

GET `/api/admin/v1/app-downloads` также возвращает `iosVersion` и `androidVersion`: `{latestVersionCode, minVersionCode}`. На экране «Приложения» политика каждой платформы сохраняется вручную через PUT `/api/admin/v1/app-downloads/{android|ios}/version`, например `{latestVersionCode: 46, minVersionCode: 0}`. Оба кода — целые числа int32; актуальный > 0, минимальный ≥ 0 и ≤ актуального. Это внутренние коды сборки, отдельные от публичного имени версии `1.1.0`. При минимальном коде 0 обязательное обновление отключено. Актуальный код Android относится к Google Play; актуальный APK задаётся выбором production-релиза. Минимум Android общий для Play и APK. Значения загружаются с сервера; сохранение политики не изменяет ссылки магазинов и доступность каналов.

## Формат ответа и пагинация

Обычно сервер возвращает `Response<T> {isSuccess,message,data}`; HTTP client превращает его в `ApiResponse<T>`. Отдельные команды создания возвращают верхнеуровневый `entityId`, а не DTO опубликованной сущности. Не объявлять их ответ как карточку ресурса.

Пагинация может находиться в `X-Total-Count`, `X-Total-Pages`, `X-Current-Page`, `X-Page-Size` или в `data.totalItems/totalPages/currentPage/pageSize`. Клиентский `meta` — нормализация этих полей. У отдельных списков разные имена коллекции (`items`, `coffeeShops`); их адаптация находится рядом с API-функцией. Длина текущей страницы не равна общему количеству записей.

JSON-тела и query/header параметры сверять с API-функцией ресурса. Редактирование заявки на кофейню не использует FormData: фотографии сначала загружаются в object storage, после чего JSON содержит метаданные.

## Чекины и фотографии — контракт обновлён 14 октября 2026

Отзывы заменены публичными и личными чекинами. Клиентская карточка содержит `kind: "Shop" | "Home"`, `shop` и `author` как nullable публичные адреса, `username`, `shopName`, `text`, вложенный `rating`, `visitedAt`, `createdAtUtc`, `visibility`, `moderationState`, `contentRevision`, `rejectionReason`, плоские поля напитка, фотографии, `helpfulCount`, `isHelpfulByCurrentUser` и необязательные `drinkPhotoUrl`/`home`. Блок `home` содержит `preparedOn`, `brewMethodCode`, `beanName`, `doseGrams`, `brewDurationSeconds`, `tasteScore`. Служебных `shopId`/`userId` в клиентской карточке нет.

- POST `/api/v1/check-ins`: `{coffeeShopSlug,text,rating,visibility?,drinkSlug?,customDrinkName?,photos?,visitedAt?}`. По умолчанию `Private`. Текст после trim — 1–1000 символов, оценки — целые 1–5, до пяти фото. Дата с часовым поясом; лимиты создания — один чекин за три часа и три за сутки UTC.
- GET/PUT/DELETE `/api/v1/check-ins/{id}`: чтение, изменение автором, удаление. PUT заменяет `{text,rating,drinkSlug?,customDrinkName?}`; отсутствие напитка очищает его. Кофейня, дата и фотографии сохраняются. Изменение публичного чекина создаёт новую ревизию модерации.
- PUT `/{id}/visibility`: `{visibility: "Private" | "Public"}`. Личный чекин сразу исключается из публичной выдачи. Состояния модерации: `NotSubmitted`, `Pending`, `Approved`, `Rejected`.
- GET `/api/v1/check-ins/mine`: Bearer, `pageNumber`, `pageSize`, `from?`, `to?`; диапазон посещений `[from,to)`, ответ `{items,totalCount}` и заголовки пагинации.
- GET `/api/v1/check-ins`: одобренные публичные карточки, `{items,nextCursor}`. GET `/api/v1/feed`: `{items:[{publishedAtUtc,checkIn}],nextCursor}`. Оба принимают `citySlug?`, `coffeeShopSlug?`, `authorSlug?`, `pageSize`, `cursor?`; курсоры несовместимы. При смене фильтров и обновлении ленты начинается первая страница. Повторные посещения остаются отдельными карточками.
- PUT/DELETE `/{id}/helpful`: Bearer, без тела, `{isHelpful,helpfulCount}`; автор не голосует за себя. POST `/{id}/reports`: Bearer, `{text}` длиной 1–2000 после trim.

POST `/api/Photos/check-in` принимает массив `{sizeBytes,fileName,contentType}`, возвращает `{photoId,uploadUrl,storageKey}`. Presigned PUT использует `Content-Type` и `x-amz-tagging: is_permanent=False`. В создание прикрепляется `{fileName,contentType,storageKey,size}`; не `sizeBytes` и не `photoId`. Форматы: JPEG, PNG, GIF, WebP, BMP, AVIF. Для отображения используется только `photos[].url`; личные и ожидающие фотографии загружаются с Bearer как Blob. URL из `storageKey` не конструируется.

Модерация доступна Moderator/Admin. Админка читает GET `/api/v1/moderation/check-ins/current` с параметрами `page`, `pageSize`, `currentState?`, `search?` до 100 символов и `userId?`. Ответ содержит `{items,totalItems,totalPages,currentPage,pageSize}`. Состояние `Pending`, `Published`, `Rejected` или `Deleted` вычисляется в Shops по текущей ревизии и дате удаления. В ответе одна строка на чекин. Без фильтра сервер возвращает все состояния публичных чекинов, включая удалённые. Поиск и подсчёт работают до пагинации. Личные чекины доступны автору в его истории.

`checkInId` и `contentRevision` обозначают чекин и текущую ревизию. При `hasCurrentSubmission: true` поля `id` и `moderationStatus` содержат ID и решение по заявке этой ревизии. Вкладками и статусом карточки управляет `currentState`. У `kind: "Shop"` используются `shopId`, `visitedAtUtc` и `rating`; у `kind: "Home"` используются `visitedAtUtc` и `home{preparedOn,brewMethodCode,beanName,doseGrams,brewDurationSeconds,tasteScore}`. GET `/api/v1/moderation/check-ins` и `/{submissionId}` обслуживают историю заявок.

PUT `/api/admin/check-ins/{checkInId}/removal` принимает `{expectedRevision,reason}`. Причина обязательна и содержит 1–1000 символов после удаления пробелов по краям. Сервер берёт ID модератора из сессии. Если автор успел изменить чекин, сервер возвращает `409`. Удаление убирает запись из публикации и сохраняет текст чекина, `deletionReason`, `deletedAtUtc` и `deletedByModeratorId`. У исторических удалений причина и ID модератора могут быть `null`. Повторный вызов для уже удалённого чекина сохраняет исходную запись об удалении.

PUT базового пути модерации принимает `{submissionId,moderationStatus,comment,rejectReason}` со строковым статусом `Approved`/`Rejected`. Причина отклонения обязательна, 2–1000 символов; непустой `comment` имеет приоритет. Ответ содержит новый статус в `data`, предыдущий в `oldEntity`. Снимок заявки не редактируется; публикация применяется через событие. Фотографии читаются с Bearer по `photos[].fullUrl`, содержащему маршрут `moderation-photos` и `revision`.

Жалобы доступны только Admin. GET `/api/admin/check-in-reports`: `status=Pending` по умолчанию, допустимы `Dismissed`/`CheckInDeleted`, статуса `All` нет; `page`, `pageSize`, ответ `{items,totalCount,page,pageSize}`. Detail `/{reportId}` возвращает `{report,checkIn}`; `checkIn:null` для исторической жалобы — штатный случай «Чекин недоступен». Целевой `checkIn` также должен передавать `kind`; для домашнего чекина `shopId` nullable, используются дата/рецепт/`tasteScore`, для посещения — `shopId` и три оценки. PUT `/{reportId}/resolution` принимает `{deleteCheckIn:boolean}`. Противоположное уже принятому решение возвращает 409.

Кофейня теперь содержит `checkInCount`, `checkIns`, `userCheckIns`; профиль — `checkInCount`, публичная статистика — `totalCoffeeShops`, `totalCheckIns`, `averageRating`. Рейтинг кофейни учитывает последнее подходящее публичное посещение каждого автора. Обзор админки использует `totalCheckIns`, `newCheckInsToday`, `pendingModerationCheckIns`; временные ряды — `newCheckIns`.

## Проверки

В обоих приложениях доступны `npm run typecheck`, `npm test -- --silent`, `npm run build`. Клиент дополнительно запускает `npm run test:ssr`. CI `.github/workflows/frontend-validation.yml` проверяет обе программы. Тесты `coffee-peek-admin/tests/apiContracts.test.ts` покрывают Public DTO list/detail/map, UUID-профиль, cityId обжарщика и преобразование адресов. Проверки фикстур подтверждают контракт фронта; реальный gateway/storage сценарий проверяется отдельно.

Для браузерных сценариев чекинов запустите dev-серверы клиента и админки, затем `npm run test:check-ins` в админке. Скрипт использует порты 5173/5174; другие адреса задаются через `COFFEE_CUSTOMER_ORIGIN` и `COFFEE_ADMIN_ORIGIN`. Все API-запросы перехватываются фикстурами. Проверяются личные фото, presign/PUT/прикрепление, сохранение напитка, видимость, удаление, полезность, жалобы, курсоры ленты и решения по заявкам; скриншоты сохраняются в `test-results/check-ins`.

## Discovery / каталог кофе — PR #334

Сверено с OpenAPI задачи и PR #334: первоначально 8a8bc274213404612e446fb46ae55fd45b8fa8a6, после деплоя — merged head 09e383e890f3596942f44176d33be09f9511da41. Live public search/facets теперь возвращают 200; admin и favorites без JWT — 401. Типы/маршруты: src/api/coffeeCatalog.ts; результаты live/mock: ../../docs/DISCOVERY-VERIFICATION.md.

- /api/admin/roaster-tags и /api/admin/coffee-filter-values: GET всех значений, POST создания; /{id} PATCH и DELETE деактивации. Slug либо groupCode+code неизменяемы. Реактивация через PATCH isActive:true.
- /api/admin/roasters/{id}/tags: GET назначений; PUT {tagIds: GUID[]} полностью заменяет их, возвращает 204. Неактивные теги нельзя назначать повторно.
- /api/admin/coffees: GET page,pageSize,status. /{id} GET карточки; PATCH {content,countryCodes,protectedFields,status,version}. Content целиком; защита базовых полей PascalCase.
- /{id}/classification: GET; PATCH {classification,protectedFields,version}, camelCase защита только классификации. /{id}/variants/{variantId}/classification PATCH {brewPurpose,protectFromImport,version}. null наследует назначение продукта. Каждая мутация увеличивает общую версию; PATCH выполняются последовательно.
- /api/admin/coffees/public-addresses/{id}: PATCH {slug,expectedRevision,reason}, только Admin. /initialize POST для отсутствующего адреса. Admin DTO не предоставляет revision существующего Draft/Archived адреса; клиент её не угадывает.
- /api/admin/coffee-import/runs?limit=30: read-only список по источникам, Applied/Failed, snapshotId, время, products/variants/added, missingAvailabilityApplied, error.

Base coffee PATCH может вернуть HTTP 409 с coffee_catalog_error; редактор трактует любой 409 как конфликт, сохраняет локальный черновик и требует явного решения перед повторной записью.


## Владение бизнесом (backend PR #364)

Контракт: [business-ownership-api.md](https://github.com/CoffeePeek/coffeepeek-backend/blob/b6b2c33de8f87f5b003a4e62a2042eee065f898b/docs/business-ownership-api.md).
Нужны развёрнутые Gateway/Shops с PR #364 и миграцией `20261028141439_AddBusinessOwnershipClaims`.

Администратор открывает `/ownership-claims` (по умолчанию `Pending`), фильтрует заявки по статусу, типу и UUID бизнеса,
переходит к деталям, проверяет контакт и текст подтверждения, затем подтверждает одобрение или отказ.
Контакт и подтверждение отображаются как текст. Модераторы и обычные пользователи не видят раздел и не отправляют запросы к нему.

| HTTP | Маршрут | Назначение |
| --- | --- | --- |
| GET | `/api/admin/ownership-claims` | `status=Pending/Approved/Rejected`, `businessType=CoffeeShop/Roaster`, `businessId`, `page`, `pageSize=20` |
| GET | `/api/admin/ownership-claims/{id}` | Заявка, текущее владение и решение |
| POST | `/api/admin/ownership-claims/{id}/approve` | `{}` или `{ "reason": "…" }` |
| POST | `/api/admin/ownership-claims/{id}/reject` | `{ "reason": "…" }`, непустая причина обязательна |
| GET | `/api/admin/ownership-changes` | История назначений/отзывов; фильтры по бизнесу и пагинация |
| PATCH | `/api/admin/shops/{id}/owner` | `{ "ownerUserId": "UUID" или null, "reason": "…" }` |
| PATCH | `/api/admin/roasters/{id}/owner` | То же; `null` отзывает доступ |

Причина решения ограничена 2000 символами после trim. В ручных операциях UI требует причину и для назначения, и для отзыва.
Списки читаются из `Response<T>.data` с `items`, `totalCount`, `page`, `pageSize`; `totalPages` рассчитывает клиент.
Общего статуса «Все» у административной очереди нет: backend без `status` возвращает ожидающие заявки.

После решения обновляются заявка и история. При HTTP 409 состояние перечитывается, комментарий сохраняется,
автоматической повторной отправки нет. У закрытой заявки кнопки решения скрыты. `Approved` не означает текущий доступ:
он читается из `hasCurrentAccess`, поэтому повтор старого одобрения после отзыва из интерфейса недоступен.
Если бизнес уже занят, одобрение блокируется; ручная смена владельца доступна в карточке бизнеса с подтверждением.

`/ownership-changes` показывает предыдущего/нового владельца, администратора, причину и связанную заявку.
В карточках опубликованных кофеен и обжарщиков есть ручное назначение и отзыв, в том числе после удаления аккаунта владельца.
Глобальная роль `Owner` не требуется. Публичный профиль обжарщика не содержит `ownerUserId`, поэтому UI не предполагает,
что отсутствие этого поля означает отсутствие владельца; отзыв доступен как явная административная операция.

Загрузка документов, сотрудники, автоматическая проверка бизнес-почты, уведомления и автоматический отзыв
при удалении аккаунта в эту реализацию не входят.

Проверки: `npm test`, `npm run build`, `npm run test:business-ownership` (браузерные fixtures без изменения реальных данных).

## Editorial collections (Moderator / Admin)

The new `/api/admin/editorial-collections` resource has separate working and
published revisions; it does not reuse personal saved collections. List supports
`query/status/scope/cityId/page/pageSize` and returns
`{items,totalItems,currentPage,pageSize,totalPages}`. Create uses `{requestId,draft}`;
save adds `expectedRevision`. Publish additionally requires the explicit saved
`revisionId`; hide/show only change visibility of the published revision.
A 409 `REVISION_CONFLICT` preserves local admin edits. All mutations return the
full editor document (`identity + draft + published`). Protected cover URLs must
be fetched as authenticated blobs, including the retained source for recropping.
See [EDITORIAL_COLLECTIONS.md](EDITORIAL_COLLECTIONS.md) for wire routes, media
reservation, limits and moderator workflow. Existing personal collection routes
and public consumer UI remain unchanged.
