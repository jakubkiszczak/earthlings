import { defineConfig } from '@playwright/test';

// Test w przeglądarce na zbudowanej grze (npm run build → vite preview).
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  // CI renderuje bez GPU (kilka klatek/s, szybkość maszyn różna) – test, który przekroczył limit czasu, dostaje do 2 powtórek
  retries: process.env.CI ? 2 : 0,
  // muzyka wioski: w testach bez wymogu kliknięcia przed odtworzeniem dźwięku
  use: { baseURL: 'http://localhost:4174', viewport: { width: 1280, height: 800 }, launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } },
  webServer: {
    command: 'npx vite preview --port 4174 --strictPort',
    port: 4174,
    reuseExistingServer: !process.env.CI,
  },
});
