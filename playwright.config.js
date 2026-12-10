import { defineConfig } from '@playwright/test';

const NO_BROWSER = /(build|engines|rules)\.spec/;

// Two input styles, because the arcade is touch first but must also work with a mouse.
export default defineConfig({
  testDir: 'tests',
  globalSetup: './tests/support/global-setup.js',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: { browserName: 'chromium', trace: 'off' },
  projects: [
    {
      name: 'phone',
      testIgnore: NO_BROWSER,
      use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
    },
    {
      name: 'desktop',
      testIgnore: NO_BROWSER,
      use: { viewport: { width: 1280, height: 800 } },
    },
    // Checks that need no browser, so they run once: the build script, and the
    // games' rules, which Node imports straight from src/.
    { name: 'node', testMatch: NO_BROWSER },
  ],
});
