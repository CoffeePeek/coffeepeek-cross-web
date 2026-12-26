jest.mock('../src/components/VideoSlot.css', () => ({}));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import VideoSlot from '../src/components/VideoSlot';

const render = (src?: string) => renderToStaticMarkup(React.createElement(VideoSlot,
  { src, label: 'Утро', children: React.createElement('img', { src: '/still.jpg', alt: '' }) }));

test('without footage the slot shows its mockup', () => {
  const html = render();
  expect(html).toContain('/still.jpg');
  expect(html).not.toContain('<video');
});

test('footage replaces the note, stays silent and does not download before it is on screen', () => {
  const html = render('/videos/morning.mp4');
  expect(html).toContain('src="/videos/morning.mp4"');
  expect(html).toContain('preload="none"');
  expect(html).toContain('muted=""');
  expect(html).toContain('aria-label="Остановить видео: Утро"');
});
