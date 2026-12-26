
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { tokens } from '../src/design-system/tokens';
import { components } from '../src/design-system/components';

test('JSON exports all TypeScript tokens and component specifications', () => {
  const json = JSON.parse(readFileSync(path.join(process.cwd(), 'src/design-system/tokens.json'), 'utf8'));
  const { dark, ...otherTokens } = tokens;
  const { meta, components: exportedComponents, themes, ...exportedTokens } = json;
  expect(meta.version).toBe('1.1.0');
  expect(themes).toEqual({ dark });
  expect(exportedTokens).toEqual(otherTokens);
  expect(exportedComponents).toEqual(components);
});

test('the shared stylesheet uses the colours of the tokens', () => {
  const css = readFileSync(path.join(process.cwd(), 'src/site.css'), 'utf8');
  const block = css.match(/:root \{([^}]+)\}/)![1];
  for (const [name, color] of [['background', tokens.dark.background], ['surface', tokens.dark.surface], ['border', tokens.dark.border], ['text', tokens.dark.textPrimary], ['muted', tokens.dark.textSecondary]]) {
    expect(block).toContain(`--site-${name}: ${color.toUpperCase()};`);
  }
  expect(block).toContain(`--site-accent: ${tokens.brand.primary};`);
});
