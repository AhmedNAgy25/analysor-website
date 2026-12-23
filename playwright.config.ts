import { defineConfig } from '@playwright/test'

const SITE = 'http://localhost:5183/analysor-website/'

export default defineConfig({
  fullyParallel: true,
  workers: 5,
  testDir: 'tests',
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: SITE, viewport: { width: 1280, height: 800 } },
  // Served under the same sub-path as GitHub Pages, so a wrong asset path fails here first.
  webServer: { command: 'npx vite preview --base /analysor-website/ --port 5183 --strictPort', url: SITE, reuseExistingServer: false },
  projects: [
    // Drawing 3D without a graphics card is heavy, and more at once would starve each other.
    { name: '3d', workers: 2, use: { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } }, testMatch: /(story|build)\.spec/ },
    { name: 'drawn', use: { launchOptions: { args: ['--disable-3d-apis'] } }, testMatch: /(drawn|pages)\.spec/ },
  ],
})
