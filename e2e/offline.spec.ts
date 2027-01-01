import { createHash } from 'node:crypto'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { OFFLINE_BUILD } from './offlineBuild.ts'
import { paperRect } from './paperRect.ts'

// 本番用のファイルを、GitHub Pages と同じように下の階層に置いて試す
const BASE = '/kakizome-react-2027/'
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.txt': 'text/plain', '.webmanifest': 'application/manifest+json',
}

let directory: string
let server: Server
let url: string

test.beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'kakizome-'))
  await cp(OFFLINE_BUILD, directory, { recursive: true })
  server = createServer((request, response) => {
    const path = new URL(request.url!, 'http://localhost').pathname
    const name = path.startsWith(BASE) ? path.slice(BASE.length) || 'index.html' : ''
    readFile(join(directory, name)).then(
      (body) => response.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream' }).end(body),
      () => response.writeHead(404).end(),
    )
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = `http://localhost:${(server.address() as AddressInfo).port}${BASE}`
})

test.afterEach(async () => {
  stop()
  await rm(directory, { recursive: true })
})

function stop() {
  server.closeAllConnections()
  server.close()
}

/** 新しい版を置く。isComplete でなければ、配信の途中で一覧とファイルが食い違った状態にする */
async function release({ isComplete }: { isComplete: boolean }) {
  const path = join(directory, 'licenses.txt')
  const before = await readFile(path)
  const after = Buffer.concat([before, Buffer.from('新しい版')])
  const hash = (data: Buffer) => createHash('sha256').update(data).digest('base64')
  const worker = (await readFile(join(directory, 'sw.js'), 'utf8'))
    .replace(hash(before), hash(after))
    .replace(/const VERSION = '\w+'/, "const VERSION = 'next'")
  await writeFile(join(directory, 'sw.js'), worker)
  if (isComplete) await writeFile(path, after)
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function openReady(page: Page) {
  await page.goto(url)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
    }
  })
}

async function write(page: Page) {
  const { x, y, width, height } = await paperRect(page)
  await page.mouse.move(x + width * 0.3, y + height * 0.4)
  await page.mouse.down()
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x + width * (0.3 + 0.05 * i), y + height * 0.4)
    await page.waitForTimeout(20)
  }
  await page.mouse.up()
  await expect(button(page, '戻す')).toBeEnabled()
}

test('一度開けば、圏外でも開いて書け、画像にできる', async ({ page, context }) => {
  await openReady(page)
  await expect(page.locator('html')).toHaveAttribute('data-icons-ready', '')
  await button(page, 'その他').click()
  await expect(page.getByRole('heading', { name: '圏外で使う' })).toBeVisible()
  await button(page, '落款を押す').click()
  await page.getByRole('textbox', { name: '印にする字' }).fill('春')
  await expect(button(page, '紙に押す')).toBeEnabled()
  await page.keyboard.press('Escape')
  // 書体を残し終えるのを待つ
  await expect.poll(() => page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) => name.endsWith(':fonts'))
    return names.length > 0 ? (await (await caches.open(names[0]!)).keys()).filter(({ url }) => url.includes('gstatic')).length : 0
  })).toBeGreaterThan(1)
  // 開き直しても、アイコンと使った字の書体が読めている
  const loadedFonts = () => page.evaluate(() => [...document.fonts].filter(({ status }) => status === 'loaded').map(({ family }) => family.replaceAll('"', '')))

  stop()
  await context.setOffline(true)
  await page.reload()
  await write(page)
  await expect(page.locator('html')).toHaveAttribute('data-icons-ready', '')
  await button(page, '画像で保存・共有').click()
  await expect(page.locator('[aria-busy=false] > img')).toBeVisible()
  await button(page, '閉じる').click()

  await button(page, 'その他').click()
  await button(page, '落款を押す').click()
  await expect(button(page, '紙に押す')).toBeEnabled()
  await expect.poll(loadedFonts).toEqual(expect.arrayContaining(['Material Symbols Outlined', 'Yuji Syuku']))
  await expect(page.getByText('毛筆の書体を読み込めず')).toHaveCount(0)
  // 使ったことのない字は、代わりの書体になることを伝える
  await page.getByRole('textbox', { name: '印にする字' }).fill('鷹')
  await expect(page.getByText('毛筆の書体を読み込めず')).toBeVisible()
  await expect(button(page, '紙に押す')).toBeEnabled()

  await page.goto(`${url}?debug`)
  await expect(page.getByTestId('environment')).toBeVisible()
})

test('新しい版は、押したときだけ切り替わり、書きかけは残る', async ({ page }) => {
  await openReady(page)
  await expect(page.getByText('新しい版があります')).toHaveCount(0)
  await write(page)
  const version = () => page.evaluate(async () => (await caches.keys()).filter((name) => name.includes(':app:')).map((name) => name.split(':').at(-1)))
  const [first] = await version()

  await release({ isComplete: true })
  await page.reload()
  await expect(page.getByText('新しい版があります')).toBeVisible()
  const licenses = () => page.evaluate(async () => (await (await fetch('licenses.txt')).text()).includes('新しい版'))
  // 押すまでは、前の版のまま
  expect(await licenses()).toBe(false)
  expect(await version()).toContain(first)

  const reloaded = page.waitForEvent('load')
  await button(page, '更新').click()
  await reloaded
  await expect.poll(version).toEqual(['next'])
  expect(await licenses()).toBe(true)
  await expect(button(page, '戻す')).toBeEnabled()
  await expect(page.getByText('新しい版があります')).toHaveCount(0)
})

test('配信の途中で新旧が混ざったら、前の版を使い続ける', async ({ page }) => {
  await openReady(page)
  await release({ isComplete: false })
  await page.reload()
  await page.waitForTimeout(1000)
  await expect(page.getByText('新しい版があります')).toHaveCount(0)
  stop()
  await page.reload()
  await write(page)
})

test('ホーム画面に置くための情報とアイコンがそろっている', async ({ page }) => {
  await page.goto(url)
  const found = await page.evaluate(async () => {
    const at = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href
    const manifest = (await (await fetch(at)).json()) as { start_url: string; icons: { src: string; sizes: string }[] }
    const sizeOf = async (src: string) => {
      const image = new Image()
      image.src = new URL(src, at).href
      await image.decode()
      return `${image.naturalWidth}x${image.naturalHeight}`
    }
    const icons = await Promise.all(manifest.icons.filter(({ sizes }) => sizes !== 'any').map(async ({ src, sizes }) => [sizes, await sizeOf(src)]))
    const touch = await sizeOf(document.querySelector<HTMLLinkElement>('link[rel=apple-touch-icon]')!.href)
    return { start: new URL(manifest.start_url, at).href, icons, touch }
  })
  expect(found.start).toBe(url)
  for (const [expected, actual] of found.icons) expect(actual).toBe(expected)
  expect(found.touch).toBe('180x180')
})
