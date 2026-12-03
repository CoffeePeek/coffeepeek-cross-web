import { act, createElement, useState } from 'react';
import { JSDOM } from 'jsdom';
import { TimeRangeSlider } from '../src/components/ui/TimeRangeSlider';

let dom: JSDOM;
let root: ReturnType<typeof import('react-dom/client').createRoot>;
let changes: jest.Mock;

beforeEach(() => {
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost', pretendToBeVisual: true });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
  changes = jest.fn();
  root = require('react-dom/client').createRoot(document.getElementById('root'));
});

afterEach(async () => { await act(async () => root.unmount()); dom.window.close(); });

async function mount(openTime = '08:17', closeTime = '22:43', disabled = false) {
  function Controlled() {
    const [times, setTimes] = useState({ openTime, closeTime });
    return createElement(TimeRangeSlider, { ...times, disabled, dayLabel: 'Понедельник', onChange: next => { changes(next); setTimes(next); } });
  }
  await act(async () => root.render(createElement(Controlled)));
}

const thumb = (kind: string) => document.querySelector<HTMLElement>(`[data-time-range-handle="${kind}"]`)!;
async function key(kind: string, value: string, shiftKey = false) {
  await act(async () => thumb(kind).dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: value, shiftKey, bubbles: true })));
}

test('mounting preserves minute precision and keyboard edits retain the other boundary', async () => {
  await mount();
  expect(changes).not.toHaveBeenCalled();
  expect(thumb('opening').getAttribute('aria-valuenow')).toBe('497');
  expect(thumb('closing').getAttribute('aria-valuenow')).toBe('1363');
  await key('opening', 'ArrowRight');
  expect(changes).toHaveBeenLastCalledWith({ openTime: '08:32', closeTime: '22:43' });
  await key('opening', 'ArrowLeft', true);
  expect(changes).toHaveBeenLastCalledWith({ openTime: '08:31', closeTime: '22:43' });
});

test('Home and End keep distinct closing thumb positions while both save API midnight', async () => {
  await mount();
  await key('closing', 'Home');
  expect(changes).toHaveBeenLastCalledWith({ openTime: '08:17', closeTime: '00:00' });
  expect(thumb('closing').getAttribute('aria-valuenow')).toBe('0');
  await key('closing', 'End');
  expect(changes).toHaveBeenLastCalledWith({ openTime: '08:17', closeTime: '00:00' });
  expect(thumb('closing').getAttribute('aria-valuenow')).toBe('1440');
  expect(thumb('closing').getAttribute('aria-valuetext')).toBe('00:00 следующего дня');
});

test('equal times remain neutral and both overlapping controls remain independently reachable', async () => {
  await mount('00:00', '00:00');
  expect(changes).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('Открытие и закрытие совпадают');
  expect(thumb('opening').tabIndex).toBe(0);
  expect(thumb('closing').tabIndex).toBe(0);
  expect(thumb('opening').style.top).not.toBe(thumb('closing').style.top);
});

test('closed-day controls ignore edits without modifying saved times', async () => {
  await mount('08:17', '22:43', true);
  expect(thumb('opening').getAttribute('aria-disabled')).toBe('true');
  expect(thumb('closing').tabIndex).toBe(-1);
  await key('opening', 'ArrowRight');
  expect(changes).not.toHaveBeenCalled();
});

test('pressing a thumb edge preserves precision and subsequent dragging preserves the grab offset', async () => {
  await mount();
  const track = document.querySelector<HTMLElement>('[data-time-range-track]')!;
  track.getBoundingClientRect = () => ({ left: 100, width: 480 } as DOMRect);
  Object.assign(track, { setPointerCapture: jest.fn(), hasPointerCapture: () => true, releasePointerCapture: jest.fn() });
  const pointer = (kind: string, x: number) => {
    const event = new dom.window.MouseEvent(kind, { clientX: x, button: 0, bubbles: true, cancelable: true });
    Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
    return event;
  };
  await act(async () => thumb('opening').dispatchEvent(pointer('pointerdown', 275)));
  expect(changes).not.toHaveBeenCalled();
  await act(async () => track.dispatchEvent(pointer('pointermove', 285)));
  expect(changes).toHaveBeenLastCalledWith({ openTime: '08:45', closeTime: '22:43' });
  await act(async () => track.dispatchEvent(pointer('pointerup', 285)));
});
