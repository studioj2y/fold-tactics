import { defineConfig } from '@playwright/test';

const port = Number(process.env.PW_PORT || 4173);
const baseUrl = `http://127.0.0.1:${port}`;
const channel =
  process.env.PW_CHANNEL !== undefined
    ? process.env.PW_CHANNEL || undefined
    : process.platform === 'win32'
      ? 'msedge'
      : undefined;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  expect: {
    timeout: 15_000
  },
  use: {
    baseURL: baseUrl,
    ...(channel ? { channel } : {}),
    launchOptions: {
      args: [
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist'
      ]
    }
  },
  webServer: {
    command: `npm run dev -- --port ${port} --host 127.0.0.1 --strictPort`,
    url: baseUrl,
    reuseExistingServer: !process.env.PW_PORT,
    timeout: 60000
  }
});
