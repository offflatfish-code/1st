import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:4178'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 60_000,
  expect: { timeout: 12_000 },
  outputDir: 'test-results',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: url, channel: 'chrome',
    viewport: { width: 1280, height: 800 },
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npm run dev -- --port 4178',
    url, reuseExistingServer: false,
  },
})
