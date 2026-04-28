import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,          
  retries: 0,
  workers: 1,
  repeatEach: 3,
  use: {
    baseURL: 'https://www.intercars.pl',
    headless: false,                  
    viewport: { width: 1440, height: 900 },
    locale: 'pl-PL',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    launchOptions: {
      args: ['--disable-blink-features=AutomationControlled'],
    },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    extraHTTPHeaders: {
      'accept-language': 'pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7',
    },
  },
});