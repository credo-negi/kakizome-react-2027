import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { paperRect } from './paperRect.ts'

/** 紙の左上寄りに、ペンで横画を 1 本書く */
async function write(page: Page, yRatio = 0.25) {
  const { x, y, width, height } = await paperRect(page)
  await page.getByTestId('stage').evaluate(
    async (stage, { from, to, y }) => {
      const { left, top } = stage.getBoundingClientRect()
      const send = (type: string, t: number) =>
        stage.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerType: 'pen', pointerId: 1, isPrimary: true, pressure: 0.5 + t / 10,
            button: type === 'pointermove' ? -1 : 0, buttons: 1, clientX: left + from + (to - from) * t, clientY: top + y,
          }),
        )
      send('pointerdown', 0)
      for (let i = 1; i <= 10; i++) {
        await new Promise((resolve) => setTimeout(resolve, 6))
        send('pointermove', i / 10)
      }
      send('pointerup', 1)
    },
    { from: x + width * 0.2, to: x + width * 0.6, y: y + height * yRatio },
  )
}

const undo = (page: Page) => page.getByRole('button', { name: '戻す', exact: true })
const picture = (page: Page) => page.locator('[aria-busy=false] > img[alt="書いた作品"]')

async function openShare(page: Page) {
  await page.getByRole('button', { name: '画像で保存・共有' }).click()
  await expect(picture(page)).toBeVisible()
}

async function download(page: Page) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'ダウンロード' }).click()])
  return { name: file.suggestedFilename(), png: (await readFile(await file.path())).toString('base64') }
}

/** 位置(割合)と、調べる範囲の一辺(画素)。範囲の中で最も墨らしい画素を選ぶ */
type Spot = [x: number, y: number, side?: number]

/** PNG の大きさと、位置ごとの色 */
function read(page: Page, png: string, points: Spot[]) {
  return page.evaluate(
    async ({ png, points }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${png}`
      await image.decode()
      const canvas = document.createElement('canvas')
      const { width, height } = Object.assign(canvas, { width: image.naturalWidth, height: image.naturalHeight })
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      return { width, height, colors: points.map(([x, y, side = 1]) => {
        const { data } = context.getImageData(x * width - side / 2, y * height - side / 2, side, side)
        const pixels = Array.from({ length: side * side }, (_, i) => [...data.slice(i * 4, i * 4 + 4)])
        return pixels.reduce((best, pixel) => (pixel[3]! - pixel[0]! > best[3]! - best[0]! ? pixel : best))
      }) }
    },
    { png, points },
  )
}

/** 1 画素だけを見ると、かすれの白い筋に当たることがある */
const INK: Spot = [0.4, 0.25, 40]
/** 上下が逆なら、ここに墨が来る */
const MIRRORED: Spot = [0.4, 0.75, 40]

test('書きかけは、読み込み直しても残る', async ({ page }) => {
  await page.goto('/')
  await write(page)
  await write(page, 0.5)
  await undo(page).click()
  await page.getByRole('button', { name: '紙', exact: true }).click()
  await page.getByRole('radio', { name: /雲龍紙/ }).check()
  await page.reload()
  await paperRect(page)
  // 取り消した線は戻らず、残した 1 本だけがある
  await undo(page).click()
  await expect(undo(page)).toBeDisabled()
  await page.reload()
  await paperRect(page)
  await expect(undo(page)).toBeDisabled()
  await page.getByRole('button', { name: '紙', exact: true }).click()
  await expect(page.getByRole('radio', { name: /雲龍紙/ })).toBeChecked()
})

test('復元した字を、そのまま画像にして保存できる', async ({ page }) => {
  await page.goto('/')
  await write(page)
  await openShare(page)
  const before = await download(page)
  expect(before.name).toMatch(/^kakizome-\d{8}-\d{4}\.png$/)
  await page.reload()
  await openShare(page)
  const after = await download(page)
  // 画素まで同じ。PNG への圧縮は決まった手順なので、ファイルごと比べられる
  expect(after.png === before.png).toBe(true)

  const { width, height, colors } = await read(page, after.png, [INK, MIRRORED, [0, 0], [0.999, 0.999]])
  expect([width, height]).toEqual([1936, 2664])
  expect(colors[0]![0]).toBeLessThan(60)
  for (const [red, , , alpha] of colors.slice(1)) {
    expect(red).toBeGreaterThan(225)
    expect(alpha).toBe(255)
  }
})

test('背景と下敷きの線を選べる', async ({ page }) => {
  await page.goto('/')
  await write(page)
  await page.getByRole('button', { name: '紙', exact: true }).click()
  await page.getByText('中心線').click()
  await page.keyboard.press('Escape')
  await openShare(page)
  // 中心線の上で、墨の無い所
  const LINE: Spot = [0.5, 0.75]
  await page.getByText('白', { exact: true }).click()
  await expect(picture(page)).toBeVisible()
  let image = await read(page, (await download(page)).png, [INK, MIRRORED, LINE])
  expect(image.colors[0]![0]).toBeLessThan(60)
  expect(image.colors.slice(1)).toEqual([[255, 255, 255, 255], [255, 255, 255, 255]])

  await page.getByText('透明', { exact: true }).click()
  await page.getByLabel('下敷きの線を入れる').check()
  await expect(picture(page)).toBeVisible()
  image = await read(page, (await download(page)).png, [INK, MIRRORED, LINE])
  expect(image.colors[0]![3]).toBeGreaterThan(200)
  expect(image.colors[1]).toEqual([0, 0, 0, 0])
  const [red, green, , alpha] = image.colors[2]!
  expect(alpha).toBeGreaterThan(60)
  expect(red).toBeGreaterThan(green! + 60)
})

/** 共有の API を差し替える。null なら無い環境にする */
async function stubShare(page: Page, errorName: string | null | undefined) {
  await page.addInitScript((errorName) => {
    const define = (name: string, value: unknown) => Object.defineProperty(navigator, name, { value, configurable: true })
    define('canShare', errorName === null ? undefined : () => true)
    define('share', async ({ files }: { files: File[] }) => {
      document.documentElement.dataset.shared = `${files[0]!.name} ${files[0]!.type} ${navigator.userActivation.isActive}`
      if (errorName) throw new DOMException('', errorName)
    })
  }, errorName)
}

test('共有では、できあがった画像をタップの直後に渡す', async ({ page }) => {
  await stubShare(page, 'AbortError')
  await page.goto('/')
  await openShare(page)
  await page.getByRole('button', { name: '共有', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-shared', /\.png image\/png true$/)
  // 利用者がやめただけなので、何も言わない
  await expect(page.getByText(/直接渡せません/)).toHaveCount(0)
})

for (const [name, error] of [['共有の API が無い', null], ['共有を断られた', 'NotAllowedError']] as const) {
  test(`${name}ときは、画像からの保存と共有を案内する`, async ({ page }) => {
    await stubShare(page, error)
    await page.goto('/')
    await openShare(page)
    await page.getByRole('button', { name: '共有', exact: true }).click()
    await expect(page.getByText(/直接渡せません/)).toBeVisible()
    await expect(picture(page)).toBeVisible()
    await expect(picture(page)).toHaveCSS('user-select', 'text')
    expect((await download(page)).name).toContain('.png')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '画像で保存・共有' })).toBeFocused()
  })
}

test('コピーした画像を貼り付けられる', async ({ page, browserName, baseURL }) => {
  const isHttp = baseURL!.startsWith('http:')
  if (browserName === 'chromium' && !isHttp) await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await openShare(page)
  await page.getByRole('button', { name: 'コピー' }).click()
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText(/コピー(しました|を試しました|できませんでした)/)
  // 古い方法でも、貼り付けた先で画像が見えること
  if (browserName !== 'chromium' || !isHttp) return
  await page.getByRole('dialog').evaluate((dialog) => {
    const target = Object.assign(document.createElement('div'), { contentEditable: 'true', id: 'paste' })
    dialog.append(target)
    target.focus()
  })
  await page.keyboard.press('ControlOrMeta+V')
  await expect.poll(() => page.locator('#paste img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1936)
})

test('端末に残せないときは、画像での保存を勧める', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('', 'SecurityError')
    }
  })
  await page.goto('/')
  await write(page)
  await expect(undo(page)).toBeEnabled()
  await page.getByRole('button', { name: 'その他', exact: true }).click()
  await expect(page.getByText(/今は残せません/)).toBeVisible()
})

test('2 つのタブで開いても、後から書いた方が欠けずに残る', async ({ page }) => {
  await page.goto('/')
  await write(page)
  await page.reload()
  const other = await page.context().newPage()
  await other.goto('/')
  await paperRect(other)
  // 片方で消した線を、もう片方はまだ持っている
  await undo(other).click()
  await other.close()
  await page.bringToFront()
  await write(page, 0.5)
  await expect(undo(page)).toBeEnabled()
  await page.waitForTimeout(200)
  await page.reload()
  await paperRect(page)
  await undo(page).click()
  await undo(page).click()
  await expect(undo(page)).toBeDisabled()
})
