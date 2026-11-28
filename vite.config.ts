import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const version = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

// base './' – strona działa pod dowolną ścieżką (GitHub Pages: /earthlings/).
// Grafiki i fonty z assets/ są kopiowane bez zmian (publicDir).
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  publicDir: 'assets',
  build: { outDir: 'dist', assetsInlineLimit: 0, target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'] },
});
