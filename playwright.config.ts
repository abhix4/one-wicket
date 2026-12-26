import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: process.env.LOBBY_URL || 'http://localhost:5173',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: process.env.LOBBY_URL
    ? undefined
    : { command: 'pnpm dev', url: 'http://localhost:5173', reuseExistingServer: true },
  workers: 1,
  reporter: 'line',
})
