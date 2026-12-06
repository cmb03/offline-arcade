import { defineConfig } from '@playwright/test';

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
      testIgnore: /build\.spec/,
      use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
    },
    {
      name: 'desktop',
      testIgnore: /build\.spec/,
      use: { viewport: { width: 1280, height: 800 } },
    },
    // Checks on the build script itself. No browser needed, so they run once.
    { name: 'build', testMatch: /build\.spec/ },
  ],
});
