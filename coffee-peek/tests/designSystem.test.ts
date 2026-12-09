jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { tokens } from '../src/design-system/tokens';
import { components, header } from '../src/design-system/components';
import LogoMark, { HEADER_LOGO_SIZE } from '../src/components/LogoMark';

test('JSON exports all TypeScript tokens and component specifications', () => {
  const json = JSON.parse(readFileSync(path.join(process.cwd(), 'src/design-system/tokens.json'), 'utf8'));
  const { light, dark, ...otherTokens } = tokens;
  const { meta, components: exportedComponents, themes, ...exportedTokens } = json;
  expect(meta.version).toBe('1.1.0');
  expect(themes).toEqual({ light, dark });
  expect(exportedTokens).toEqual(otherTokens);
  expect(exportedComponents).toEqual(components);
});

test('documented header logo dimensions match the rendered UI', () => {
  expect(HEADER_LOGO_SIZE).toBe(header.logoSize);
  const logo = renderToStaticMarkup(React.createElement(LogoMark, { size: HEADER_LOGO_SIZE }));
  expect(logo).toContain(`width:${header.logoSize}px`);
  expect(logo).toContain(`border-radius:${header.logoBorderRadius}px`);
});
