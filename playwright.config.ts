import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  preserveOutput: 'failures-only',
  timeout: 45_000,
  expect: { timeout: 4500 },
  reporter: 'list',
})
