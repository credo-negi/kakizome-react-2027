// えんじ色の配色を src/ui/theme/colors.css に書き出す(npm run theme:generate)。
// ライブラリは配色の計算関数を公開していないため、ThemeProvider に計算させた結果を読み取る。
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import react from '@vitejs/plugin-react'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('theme', import.meta.url))
const output = fileURLToPath(new URL('../src/ui/theme/colors.css', import.meta.url))

const server = await createServer({
  configFile: false,
  root,
  cacheDir: fileURLToPath(new URL('../node_modules/.vite-theme', import.meta.url)),
  plugins: [react()],
  logLevel: 'warn',
})
const browser = await chromium.launch()
try {
  await server.listen(0)
  const page = await browser.newPage()
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => {
    const scopes = [...document.querySelectorAll('[data-omr-color-scheme]')]
    return scopes.length === 2 && scopes.every((el) => el.style.getPropertyValue('--omr-color-primary'))
  })
  const [light, dark] = await page.$$eval('[data-omr-color-scheme]', (scopes) =>
    scopes.map((el) =>
      [...el.style]
        .filter((name) => name.startsWith('--omr-color-'))
        .map((name) => `  ${name}: ${el.style.getPropertyValue(name).trim()};`)
        .join('\n'),
    ),
  )
  const indent = (block) => block.replace(/^/gm, '  ')
  await writeFile(
    output,
    `/* 自動生成。手で直さず npm run theme:generate を実行する */
:root,
[data-omr-color-scheme='light'] {
  color-scheme: light;
${light}
}

/* JavaScript が動く前から、端末の設定に合った色で表示する */
@media (prefers-color-scheme: dark) {
  :root:not([data-omr-color-scheme]) {
    color-scheme: dark;
${indent(dark)}
  }
}

[data-omr-color-scheme='dark'] {
  color-scheme: dark;
${dark}
}
`,
  )
} finally {
  await browser.close()
  await server.close()
}
