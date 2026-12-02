jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
jest.mock('../src/contexts/ToastContext', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReportCheckInButton from '../src/components/ReportCheckInButton';

const render = (props: Partial<React.ComponentProps<typeof ReportCheckInButton>> = {}) =>
  renderToStaticMarkup(React.createElement(ReportCheckInButton, { checkInId: 'post', authorId: 'author', ...props }));

test('public posts expose sharing without reporting or blocking', () => {
  const html = render();
  expect(html).toContain('aria-label="Поделиться публикацией"');
  expect(html).not.toContain('Заблокировать автора');
  expect(html).not.toContain('Пожаловаться');
});

test('legacy owner actions cannot add write controls to the public viewer', () => {
  const html = render({ actions: () => React.createElement('button', null, 'Изменить') });
  expect(html).toContain('aria-label="Поделиться публикацией"');
  expect(html).not.toContain('Изменить');
  expect(html).not.toContain('Удалить');
});

test('private posts cannot be shared, even when owner actions are provided', () => {
  expect(render({ canShare: false, actions: () => React.createElement('button', null, 'Изменить') })).toBe('');
});
