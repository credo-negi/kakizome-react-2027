// public/favicon.svg から、ホーム画面用の PNG を作る。絵柄を変えたら npm run icons:generate を実行する
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const svg = await readFile('public/favicon.svg', 'utf8')
// OS が角を切り抜くので、背景を端まで塗る
const full = svg.replace(/ rx="\d+"/, '')
/** maskable では、中央の 8 割の円より外が切り落とされることがある */
const safe = full.replace('viewBox="0 0 64 64"', 'viewBox="-6 -6 76 76" style="background:#9f353a"')

const browser = await chromium.launch()
for (const [name, size, source] of [
  ['icon-192', 192, svg],
  ['icon-512', 512, svg],
  ['icon-maskable-512', 512, safe],
  ['apple-touch-icon', 180, full],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${source}`)
  await writeFile(`public/${name}.png`, await page.screenshot({ omitBackground: true }))
}
await browser.close()
