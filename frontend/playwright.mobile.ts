import { defineConfig, devices } from '@playwright/test'
import base from './playwright.config'

export default defineConfig({
  ...base,
  testMatch: '*.mobile.ts',
  use: { baseURL: base.use?.baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'Android emulation', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
    { name: 'iOS emulation', use: { ...devices['iPhone 14'], browserName: 'webkit' } },
  ],
})
