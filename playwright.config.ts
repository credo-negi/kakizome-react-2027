import { defineConfig, devices } from '@playwright/test'
import { lanAddress } from './e2e/lanAddress.ts'

const HTTPS_PORT = 5183
const HTTP_PORT = 5184
const OFFLINE = '**/offline.spec.ts'
const address = lanAddress()
if (!address) console.warn('LAN に接続していないため、HTTP の確認を省きます')

const https = { baseURL: `https://localhost:${HTTPS_PORT}`, ignoreHTTPSErrors: true }
const http = { baseURL: `http://${address}:${HTTP_PORT}` }
// ソフトウェア描画では紙の計算が重いため、GPU があれば使う
const chromium = { ...devices['Pixel 7'], launchOptions: { args: ['--enable-gpu'] } }
const webkit = devices['iPhone 15']

// 手元に Chrome と Edge が要り、時間もかかるため、頼まれたときだけ確かめる
// 画面の大きさは、テストが前提にしているスマホの幅に揃える
const phone = { ...https, viewport: { width: 412, height: 839 }, deviceScaleFactor: 2, hasTouch: true }
const others =
  process.env.E2E_BROWSERS === 'all'
    ? [
        { name: 'firefox', use: { ...devices['Desktop Firefox'], ...phone } },
        { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome', ...phone } },
        { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge', ...phone } },
      ]
    : []

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 15_000,
  forbidOnly: !!process.env.CI,
  projects: [
    // 本番用のファイルを自分でビルドして試す
    { name: 'offline-build', testMatch: '**/offline.setup.ts' },
    { name: 'chromium-offline', testMatch: OFFLINE, dependencies: ['offline-build'], use: chromium },
    { name: 'webkit-offline', testMatch: OFFLINE, dependencies: ['offline-build'], use: webkit },
    ...[
      { name: 'chromium-https', use: { ...chromium, ...https } },
      { name: 'webkit-https', use: { ...webkit, ...https } },
      ...(address
        ? [
            { name: 'chromium-http', use: { ...chromium, ...http } },
            { name: 'webkit-http', use: { ...webkit, ...http } },
          ]
        : []),
      ...others,
    ].map((project) => ({ ...project, testIgnore: OFFLINE })),
  ],
  webServer: [
    {
      command: `npm run dev:lan -- --port ${HTTPS_PORT} --strictPort`,
      url: https.baseURL,
      ignoreHTTPSErrors: true,
      env: { KAKIZOME_CACHE_DIR: 'node_modules/.vite-e2e-https' },
    },
    ...(address
      ? [
          {
            command: `npm run dev:lan-http -- --port ${HTTP_PORT} --strictPort`,
            url: http.baseURL,
            env: { KAKIZOME_CACHE_DIR: 'node_modules/.vite-e2e-http' },
          },
        ]
      : []),
  ],
})
