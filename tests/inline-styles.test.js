// An inline style must carry its unit: `marginTop: '12px'`, never `marginTop: 12`. This version of
// Preact hands a bare number to the browser as it is, the browser cannot read it as a length, and the
// size is dropped without any error. 64 sizes were lost that way before this check was written.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Properties whose value really is a plain number.
const PLAIN_NUMBERS = new Set(['fontWeight', 'flex', 'flexGrow', 'flexShrink', 'opacity', 'zIndex', 'lineHeight', 'order']);

const screens = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? screens(path) : name.endsWith('.jsx') ? [path] : [];
});

/** Every `name: value` inside a `style={{ … }}` whose value holds a number and no quoted text. */
export function bareSizes(source) {
  const found = [];
  for (const [, body] of source.matchAll(/style=\{\{(.*?)\}\}/gs)) {
    for (const part of body.split(',')) {
      const [, name, value] = part.match(/^\s*['"]?([\w-]+)['"]?\s*:\s*(.+?)\s*$/s) || [];
      if (!name || PLAIN_NUMBERS.has(name) || /['"`]/.test(value)) continue;
      if (/\d/.test(value) && value !== '0') found.push(`${name}: ${value}`);
    }
  }
  return found;
}

describe('inline styles', () => {
  it('the check itself tells a bare size from a good one', () => {
    expect(bareSizes('<p style={{ marginTop: 12, fontWeight: 600, margin: 0 }} />')).toEqual(['marginTop: 12']);
    expect(bareSizes('<p style={{ fontSize: size * 0.34 }} />')).toEqual(['fontSize: size * 0.34']);
    expect(bareSizes('<p style={{ marginBottom: tight ? 2 : 6 }} />')).toEqual(['marginBottom: tight ? 2 : 6']);
    expect(bareSizes("<p style={{ marginTop: '12px', width: `${size}px`, margin: more ? '10px 0 0' : 0, flex: 1 }} />")).toEqual([]);
  });

  it('no screen gives a size without its unit', () => {
    const lost = screens('src').flatMap((file) => bareSizes(readFileSync(file, 'utf8')).map((size) => `${file}  ${size}`));
    expect(lost).toEqual([]);
  });
});
