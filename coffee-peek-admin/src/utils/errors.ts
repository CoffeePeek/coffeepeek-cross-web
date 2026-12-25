/** Server messages staff run into daily; anything unknown is shown as received. */
const KNOWN_ERRORS: Record<string, string> = {
  'Cannot approve shop with unvalidated address.': 'Нельзя одобрить: адрес не подтверждён. Уточните город и адрес в карточке и сохраните её.',
  'City is referenced by shops, roasters or zones.': 'Нельзя удалить: город используется в кофейнях, у обжарщиков или в зонах.',
  'A city with this name already exists.': 'Такой город уже есть.',
};

export function getErrorMessage(err: unknown, fallback: string): string {
  // fetch rejects with a TypeError when the request never reached the server; wording differs per browser.
  if (err instanceof TypeError && /fetch|network|load failed/i.test(err.message)) return 'Нет связи с сервером. Проверьте интернет и повторите.';
  if (err && typeof err === 'object' && 'message' in err) {
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return KNOWN_ERRORS[message.trim()] ?? message;
  }
  if (typeof err === 'string' && err.trim()) return err;
  return fallback;
}
