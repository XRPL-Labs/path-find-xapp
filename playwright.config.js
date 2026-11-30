import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 2,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } }
  ],
  webServer: {
    // Reproduce legacy production settings: the original app ignored this
    // obsolete endpoint, while its public API key still needs to work.
    env: {
      VUE_APP_API_ENDPOINT: 'https://legacy-api.invalid',
      VUE_APP_XAPP_KEY: 'test-public-xapp-key',
      VITE_API_ENDPOINT: '',
      VITE_XAPP_KEY: ''
    },
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 5173 --strictPort',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI
  }
})
