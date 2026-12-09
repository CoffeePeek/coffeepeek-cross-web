jest.mock('../src/api/editorialCollections', () => ({ findEditorialShops: jest.fn(async () => ({ items: [], nextCursor: null })) }));

import { act, createElement, type ComponentType, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FormProvider, useForm } from 'react-hook-form';
import { JSDOM } from 'jsdom';
import { EditorialShopPicker } from '../src/components/editorial/EditorialShopPicker';
import { editorialDraftFromForm, emptyEditorialForm, type EditorialFormValues } from '../src/utils/editorialCollections';

const items = ['A', 'B', 'C'].map(name => ({ shopId: name, name, available: true, noteRu: `Комментарий ${name}`, noteBe: '' }));
const save = jest.fn();
function Editor({ disabled }: { disabled: boolean }) {
  const form = useForm<EditorialFormValues>({ defaultValues: { ...emptyEditorialForm(), titleRu: 'Подборка', items } });
  const FormProviderComponent = FormProvider as unknown as ComponentType<typeof form & { children: ReactNode }>;
  return createElement(FormProviderComponent, { ...form, children: createElement('form', {
    onSubmit: form.handleSubmit(values => save(editorialDraftFromForm(values))),
  }, createElement(EditorialShopPicker, { disabled }), createElement('button', { type: 'submit' }, 'Save')) });
}

let dom: JSDOM;
let root: ReturnType<typeof import('react-dom/client')['createRoot']>;
let client: QueryClient;
let render: (disabled?: boolean) => Promise<void>;
const globals = ['window', 'document', 'HTMLElement', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'IS_REACT_ACT_ENVIRONMENT'] as const;
let originals: Map<string, PropertyDescriptor | undefined>;
beforeEach(async () => {
  save.mockClear();
  dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
  originals = new Map(globals.map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window), requestAnimationFrame: jest.fn(() => 1), cancelAnimationFrame: jest.fn(), IS_REACT_ACT_ENVIRONMENT: true });
  Object.assign(dom.window.HTMLElement.prototype, { setPointerCapture: jest.fn(), hasPointerCapture: () => true, releasePointerCapture: jest.fn() });
  const { createRoot } = require('react-dom/client');
  root = createRoot(document.getElementById('root'));
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  render = async (disabled = false) => {
    await act(async () => {
      root.render(createElement(QueryClientProvider, { client }, createElement(Editor, { disabled })));
      await new Promise(resolve => setTimeout(resolve, 0));
    });
    rows().forEach((row, index) => {
      row.getBoundingClientRect = () => ({ top: index * 100, bottom: (index + 1) * 100, height: 100 } as DOMRect);
    });
  };
  await render();
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  dom.window.close();
  for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
});
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-reorder-id]')];
const order = () => rows().map(row => row.querySelector('p')!.textContent);
const handle = () => rows()[0].querySelector('button')!;
async function pointer(element: Element, type: string, y: number, pointerType = 'mouse') {
  const event = new dom.window.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 10, clientY: y });
  Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true }, pointerType: { value: pointerType } });
  await act(async () => { element.dispatchEvent(event); });
}
async function submit() {
  await act(async () => { document.querySelector('form')!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })); });
}

test.each(['mouse', 'touch'])('%s drag reorders shops with their own comments in the saved payload', async pointerType => {
  const grip = handle();
  await pointer(grip, 'pointerdown', 20, pointerType);
  await pointer(grip, 'pointermove', 290, pointerType);
  expect(order()).toEqual(['1. A', '2. B', '3. C']); // Preview never mutates the draft before dropping.
  await pointer(grip, 'pointerup', 290, pointerType);
  expect(order()).toEqual(['1. B', '2. C', '3. A']);
  await submit();
  expect(save.mock.calls[0][0].items).toEqual([
    { shopId: 'B', noteRu: 'Комментарий B', noteBe: null },
    { shopId: 'C', noteRu: 'Комментарий C', noteBe: null },
    { shopId: 'A', noteRu: 'Комментарий A', noteBe: null },
  ]);
});

test.each(['Escape', 'pointercancel', 'lostpointercapture'])('%s cancels a drag without changing the saved order', async reason => {
  const grip = handle();
  await pointer(grip, 'pointerdown', 20);
  await pointer(grip, 'pointermove', 290);
  if (reason === 'Escape') await act(async () => { window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' })); });
  else await pointer(grip, reason, 290);
  await pointer(grip, 'pointerup', 290);
  expect(order()).toEqual(['1. A', '2. B', '3. C']);
  expect(document.querySelector('[data-reorder-id]')!.className).not.toContain('opacity-50');
});

test('a click or disabled form cannot reorder shops; arrow buttons remain an alternative', async () => {
  let grip = handle();
  await pointer(grip, 'pointerdown', 20);
  await pointer(grip, 'pointerup', 21);
  expect(order()).toEqual(['1. A', '2. B', '3. C']);
  await render(true);
  grip = handle();
  await pointer(grip, 'pointerdown', 20);
  await pointer(grip, 'pointermove', 290);
  await pointer(grip, 'pointerup', 290);
  expect(order()).toEqual(['1. A', '2. B', '3. C']);
  await render(false);
  await act(async () => { document.querySelector<HTMLButtonElement>('[aria-label="Опустить A"]')!.click(); });
  expect(order()).toEqual(['1. B', '2. A', '3. C']);
});

test('dragging to the top and becoming disabled mid-drag retain stable shop identities', async () => {
  const last = rows()[2].querySelector('button')!;
  await pointer(last, 'pointerdown', 270);
  await pointer(last, 'pointermove', 5);
  await pointer(last, 'pointerup', 5);
  expect(order()).toEqual(['1. C', '2. A', '3. B']);
  await render();
  const grip = handle();
  await pointer(grip, 'pointerdown', 20);
  await pointer(grip, 'pointermove', 290);
  await render(true);
  await pointer(grip, 'pointerup', 290);
  expect(order()).toEqual(['1. C', '2. A', '3. B']);
});

test('holding a dragged shop near the edge scrolls its container and cancellation stops the animation', async () => {
  const container = document.querySelector('form')!;
  container.style.overflowY = 'auto';
  Object.defineProperties(container, { scrollHeight: { value: 1000 }, clientHeight: { value: 100 } });
  container.getBoundingClientRect = () => ({ top: 0, bottom: 100, height: 100 } as DOMRect);
  const grip = handle();
  await pointer(grip, 'pointerdown', 20);
  await pointer(grip, 'pointermove', 95);
  const frame = jest.mocked(requestAnimationFrame).mock.calls[0][0];
  await act(async () => frame(0));
  expect(container.scrollTop).toBeGreaterThan(0);
  await pointer(grip, 'pointercancel', 95);
  expect(cancelAnimationFrame).toHaveBeenCalled();
  expect(order()).toEqual(['1. A', '2. B', '3. C']);
});
