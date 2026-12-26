import { getErrorMessage } from '../src/utils/errors';

test('daily server errors and lost connections are explained in Russian', () => {
  expect(getErrorMessage(new Error('Cannot approve shop with unvalidated address.'), 'Ошибка')).toContain('адрес не подтверждён');
  expect(getErrorMessage(new TypeError('Failed to fetch'), 'Ошибка')).toContain('Нет связи');
  expect(getErrorMessage(new TypeError('NetworkError when attempting to fetch resource.'), 'Ошибка')).toContain('Нет связи');
  // Unknown messages and programming errors are not disguised.
  expect(getErrorMessage(new Error('Shop is archived.'), 'Ошибка')).toBe('Shop is archived.');
  expect(getErrorMessage(new TypeError('x is undefined'), 'Ошибка')).toBe('x is undefined');
  expect(getErrorMessage(null, 'Ошибка')).toBe('Ошибка');
});
