jest.mock('../src/contexts/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { tokens } from '../src/design-system/tokens';
import { components } from '../src/design-system/components';

test('JSON exports all TypeScript tokens and component specifications', () => {
  const json = JSON.parse(readFileSync(path.join(process.cwd(), 'src/design-system/tokens.json'), 'utf8'));
  const { light, dark, ...otherTokens } = tokens;
  const { meta, components: exportedComponents, themes, ...exportedTokens } = json;
  expect(meta.version).toBe('1.1.0');
  expect(themes).toEqual({ light, dark });
  expect(exportedTokens).toEqual(otherTokens);
  expect(exportedComponents).toEqual(components);
});

test('the shared stylesheet uses the colours of the theme tokens', () => {
  const css = readFileSync(path.join(process.cwd(), 'src/site.css'), 'utf8');
  const [dark, light] = [css.match(/:root \{([^}]+)\}/)![1], css.match(/:root\[data-theme="light"\] \{([^}]+)\}/)![1]];
  for (const [block, theme] of [[dark, tokens.dark], [light, tokens.light]] as const) {
    for (const [name, color] of [['background', theme.background], ['surface', theme.surface], ['border', theme.border], ['text', theme.textPrimary], ['muted', theme.textSecondary]]) {
      expect(block).toContain(`--site-${name}: ${color.toUpperCase()};`);
    }
  }
  expect(dark).toContain(`--site-accent: ${tokens.brand.primary};`);
});
