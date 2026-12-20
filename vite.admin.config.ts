import { defineConfig } from 'vite';

// Panel superadmina (admin/) – osobna strona, nie trafia na GitHub Pages. Budowa: npm run build:admin → dist-admin/,
// serwuje ją serwer gry na ADMIN_PORT. Podgląd na żywo: npm run dev:admin (adresy /admin-api idą do serwera na 2580).
export default defineConfig({
  root: 'admin',
  base: '/',
  publicDir: false,
  build: { outDir: '../dist-admin', emptyOutDir: true, target: 'es2022', sourcemap: false },
  server: { port: 5299, strictPort: true, proxy: { '/admin-api': 'http://127.0.0.1:2580' } },
});
