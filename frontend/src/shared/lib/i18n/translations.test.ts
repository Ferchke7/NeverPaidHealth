import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { ru } from './translations/ru.ts';
import { en } from './translations/en.ts';
import { uz } from './translations/uz.ts';
import { useI18nStore } from './i18n.ts';

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.test.tsx')
    ) {
      out.push(full);
    }
  }
  return out;
}

describe('i18n translations key parity & reactive translator', () => {
  it('en has all keys from ru', () => {
    const ruKeys = Object.keys(ru);
    const enKeys = new Set(Object.keys(en));
    const missingInEn = ruKeys.filter((k) => !enKeys.has(k));
    expect(missingInEn).toEqual([]);
  });

  it('uz has all keys from ru', () => {
    const ruKeys = Object.keys(ru);
    const uzKeys = new Set(Object.keys(uz));
    const missingInUz = ruKeys.filter((k) => !uzKeys.has(k));
    expect(missingInUz).toEqual([]);
  });

  it('ru has all keys from en', () => {
    const enKeys = Object.keys(en);
    const ruKeys = new Set(Object.keys(ru));
    const missingInRu = enKeys.filter((k) => !ruKeys.has(k));
    expect(missingInRu).toEqual([]);
  });

  it('returns a fresh t closure on setLanguage so useMemo(..., [t]) consumers update immediately', () => {
    useI18nStore.getState().setLanguage('ru');
    const tRu = useI18nStore.getState().t;
    expect(tRu('nav.gym')).toBe('Зал');

    useI18nStore.getState().setLanguage('uz');
    const tUz = useI18nStore.getState().t;
    expect(tUz).not.toBe(tRu);
    expect(tUz('nav.gym')).toBe('Zal');

    useI18nStore.getState().setLanguage('en');
    const tEn = useI18nStore.getState().t;
    expect(tEn).not.toBe(tUz);
    expect(tEn('nav.gym')).toBe('Gym');

    useI18nStore.getState().setLanguage('ru');
  });

  it('covers 100% of static t(...) keys referenced across src/', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const srcRoot = path.resolve(here, '../../..');
    const files = collectSourceFiles(srcRoot);

    const ruKeys = new Set(Object.keys(ru));
    const enKeys = new Set(Object.keys(en));
    const uzKeys = new Set(Object.keys(uz));

    const missing: string[] = [];
    const callRe = /\bt\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g;

    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = callRe.exec(text)) !== null) {
        const key = match[1];
        if (!ruKeys.has(key) || !enKeys.has(key) || !uzKeys.has(key)) {
          missing.push(`${key} in ${path.relative(srcRoot, file)}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });
});
