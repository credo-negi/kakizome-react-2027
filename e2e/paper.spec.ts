import { expect, test, type Page } from '@playwright/test'
import { paperRect } from './paperRect.ts'

type Finger = { id: number; x: number; y: number }

async function touch(page: Page, type: string, fingers: Finger[]) {
  await page.getByTestId('stage').evaluate(
    (stage, { type, fingers }) => {
      const { left, top } = stage.getBoundingClientRect()
      for (const { id, x, y } of fingers) {
        stage.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerType: 'touch', pointerId: id, isPrimary: id === 1,
            clientX: left + x, clientY: top + y,
          }),
        )
      }
    },
    { type, fingers },
  )
}

async function pinch(page: Page, from: [Finger, Finger], to: [Finger, Finger]) {
  await touch(page, 'pointerdown', from)
  for (let i = 1; i <= 8; i++) {
    const at = from.map((f, k) => ({ id: f.id, x: f.x + ((to[k]!.x - f.x) * i) / 8, y: f.y + ((to[k]!.y - f.y) * i) / 8 }))
    await touch(page, 'pointermove', at)
    await page.waitForTimeout(16)
  }
  await touch(page, 'pointerup', to)
}

const apart = (cx: number, cy: number, d: number): [Finger, Finger] => [
  { id: 1, x: cx - d / 2, y: cy },
  { id: 2, x: cx + d / 2, y: cy },
]

test('2 本指で拡大し、指の間の位置を保ち、全体表示に戻せる', async ({ page }) => {
  await page.goto('/')
  const before = await paperRect(page)
  const [cx, cy] = [before.x + before.width / 2, before.y + before.height / 2]
  await pinch(page, apart(cx, cy, 80), apart(cx, cy, 200))
  const after = await paperRect(page)
  expect(after.width / before.width).toBeCloseTo(2.5, 1)
  expect(after.x + after.width / 2).toBeCloseTo(cx, 0)
  expect(after.y + after.height / 2).toBeCloseTo(cy, 0)

  await page.getByRole('button', { name: '全体を表示' }).click()
  expect(await paperRect(page)).toEqual(before)
  await expect(page.getByRole('button', { name: '全体を表示' })).toHaveCount(0)
})

test('縮めすぎても、離すと全体表示に戻る', async ({ page }) => {
  await page.goto('/')
  const before = await paperRect(page)
  await pinch(page, apart(180, 300, 200), apart(180, 300, 60))
  expect(await paperRect(page)).toEqual(before)
})

test('1 本指とペンでは、紙が動かない', async ({ page }) => {
  await page.goto('/')
  const before = await paperRect(page)
  await touch(page, 'pointerdown', [{ id: 1, x: 100, y: 200 }])
  await touch(page, 'pointermove', [{ id: 1, x: 200, y: 400 }])
  await touch(page, 'pointerup', [{ id: 1, x: 200, y: 400 }])
  expect(await paperRect(page)).toEqual(before)
})

test('ホイールとキーボードで操作でき、ページ自体は拡大しない', async ({ page }) => {
  await page.goto('/')
  const before = await paperRect(page)
  const wheel = (init: { deltaY: number; ctrlKey?: boolean }) =>
    page.getByTestId('stage').evaluate((stage, init) => {
      const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: 200, clientY: 300, ...init })
      stage.dispatchEvent(event)
      return event.defaultPrevented
    }, init)
  for (let i = 0; i < 4; i++) expect(await wheel({ deltaY: -40, ctrlKey: true })).toBe(true)
  const zoomed = await paperRect(page)
  expect(zoomed.width).toBeGreaterThan(before.width * 2)
  await wheel({ deltaY: 50 })
  expect((await paperRect(page)).y).toBeLessThan(zoomed.y)

  await page.getByTestId('stage').press('0')
  expect(await paperRect(page)).toEqual(before)
  await page.getByTestId('stage').press('+')
  expect((await paperRect(page)).width).toBeGreaterThan(before.width)
})

test('全種類の紙を、縦と横で切り替えられる', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => {
    // シートの高さを測る ResizeObserver の通知で、WebKit だけがエラーとして扱う。動作には影響しない
    if (!error.message.startsWith('ResizeObserver loop')) errors.push(error.message)
  })
  page.on('console', (message) => {
    // 見本を読み取るときに出る、速さについてのメモは除く
    if (/webgl|gl_|shader/i.test(message.text()) && !/Performance|expensive emulation/.test(message.text())) errors.push(message.text())
  })
  await page.goto('/')
  await page.getByRole('button', { name: '紙', exact: true }).click()
  const papers = page.getByRole('group', { name: '大きさ' }).getByRole('radio')
  await expect(papers).toHaveCount(11)
  for (const direction of ['縦', '横']) {
    await page.getByRole('radio', { name: direction, exact: true }).check()
    for (const paper of await papers.all()) {
      const label = (await paper.locator('..').textContent())!
      const [, width, height] = /約 (\d+)×(\d+)/.exec(label)!.map(Number) as [number, number, number]
      const expected = direction === '縦' ? width / height : height / width
      await paper.check()
      await expect
        .poll(async () => {
          const [, , w, h] = (await page.locator('canvas[data-paper-rect]').getAttribute('data-paper-rect'))!.split(' ').map(Number)
          return Math.abs(w! / h! / expected - 1)
        })
        .toBeLessThan(0.01)
    }
  }
  expect(errors).toEqual([])
})

test('WebGL の状態を失っても、紙が元どおりに戻る', async ({ page }) => {
  await page.goto('/')
  await paperRect(page)
  // 途中でアイコンが現れて、写りが変わるのを防ぐ
  await expect(page.locator('html')).toHaveAttribute('data-icons-ready', '')
  const stage = page.getByTestId('stage')
  const before = await stage.screenshot()
  await page.locator('canvas[data-paper-rect]').evaluate(async (canvas: HTMLCanvasElement) => {
    const extension = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    const once = (name: string) => new Promise((resolve) => canvas.addEventListener(name, resolve, { once: true }))
    const lost = once('webglcontextlost')
    extension.loseContext()
    await lost
    await new Promise((resolve) => setTimeout(resolve, 50))
    const restored = once('webglcontextrestored')
    extension.restoreContext()
    await restored
  })
  await page.waitForTimeout(300)
  expect((await stage.screenshot()).equals(before)).toBe(true)
})

test('WebGL2 が使えない端末では、理由を伝える', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('この端末では紙を表示できません')
})
