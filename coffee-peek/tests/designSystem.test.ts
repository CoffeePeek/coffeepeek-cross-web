
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { tokens } from '../src/design-system/tokens';
import { components } from '../src/design-system/components';

test('JSON exports all TypeScript tokens and component specifications', () => {
  const json = JSON.parse(readFileSync(path.join(process.cwd(), 'src/design-system/tokens.json'), 'utf8'));
  const { dark, light, ...otherTokens } = tokens;
  const { meta, components: exportedComponents, themes, ...exportedTokens } = json;
  expect(meta.version).toBe('2.0.0');
  expect(themes).toEqual({ dark, light });
  expect(exportedTokens).toEqual(otherTokens);
  expect(exportedComponents).toEqual(components);
});

test('the stylesheet uses the generated tokens', () => {
  const css = readFileSync(path.join(process.cwd(), 'src/design-system/tokens.css'), 'utf8');
  expect(css).toContain(`--color-accent: ${tokens.dark.accent};`);
  expect(css).toContain(`--radius-card: ${tokens.radius.card}px;`);
  expect(readFileSync(path.join(process.cwd(), 'index.css'), 'utf8')).toContain('src/design-system/tokens.css');
});

test('screens take colours, text sizes and radii from the tokens', () => {
  // The map style draws streets and water, the shop card stands in for a photo: neither is part of the interface.
  const own = ['src/map/osmMap.ts', 'src/components/ShopPhotoPlaceholder.tsx'];
  const known = new Set(Object.values(tokens.dark).map(color => color.toLowerCase()).filter(color => color !== '#ffffff'));
  const files = readdirSync('src', { recursive: true }).map(file => path.join('src', String(file)).replaceAll('\\', '/'))
    .filter(file => /\.(css|tsx?)$/.test(file) && !file.startsWith('src/design-system/') && !own.includes(file));
  const wrong = files.flatMap(file => {
    const source = readFileSync(file, 'utf8');
    return [
      ...(source.match(/#[0-9a-f]{6}\b/gi) ?? []).filter(color => known.has(color.toLowerCase())),
      ...(source.match(/font-size: ?\d+px|border-radius: ?(?:[1-9]|[1-9]\d)px|\btext-(?:xs|sm|base|lg|xl|\dxl|\[\d+px\])(?=[\s"'`])|\brounded(?:-[trbl])?-(?:sm|md|lg|\dxl|xl|\[\d+px\])(?=[\s"'`])/g) ?? []),
      ...(source.match(/\b(?:bg|text|border)-(?:red|stone|gray|emerald|green|yellow|amber)-\d+/g) ?? []),
    ].map(match => `${file}: ${match}`);
  });
  expect(wrong).toEqual([]);
});

test('the app name is written in lower case everywhere people read it', () => {
  const files = ['index.html', 'support.html', 'api/public-page.mjs', 'scripts/prerender-home.mjs', 'email-templates/confirm-email.html',
    ...readdirSync('src', { recursive: true }).map(file => path.join('src', String(file))).filter(file => /\.(tsx?|mjs|json)$/.test(file))];
  // Component names such as applyCoffeePeekStyle stay; the schema keeps the old spelling as an alternate name for search engines.
  const wrong = files.filter(file => /(?<![A-Za-z./])CoffeePeek(?![A-Za-z])/.test(readFileSync(file, 'utf8').replace("'CoffeePeek', 'coffeepeek.by'", '')));
  expect(wrong).toEqual([]);
});
