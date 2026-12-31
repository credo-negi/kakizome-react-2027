import { expect, test, type Page } from '@playwright/test'
import { paperRect } from './paperRect.ts'

/** 紙の左から右へ、ゆっくり 1 本引く */
async function drawLine(page: Page, y: number) {
  await page.getByTestId('stage').evaluate(async (stage, y) => {
    const { left, top } = stage.getBoundingClientRect()
    const send = (type: string, x: number) =>
      stage.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true, cancelable: true, pointerType: 'pen', pointerId: 1, isPrimary: true, pressure: 0.6,
          button: type === 'pointermove' ? -1 : 0, buttons: 1, clientX: left + x, clientY: top + y,
        }),
      )
    send('pointerdown', 60)
    for (let i = 1; i <= 24; i++) {
      await new Promise((resolve) => setTimeout(resolve, 8))
      send('pointermove', 60 + i * 11)
    }
    send('pointerup', 324)
  }, y)
}

async function paperShot(page: Page) {
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
  })
  return page.screenshot({ clip: await paperRect(page) })
}

async function setInk(page: Page, values: Record<string, number>, manual = false) {
  await page.getByRole('button', { name: '墨', exact: true }).click()
  for (const [name, value] of Object.entries(values)) await page.getByRole('slider', { name }).fill(String(value))
  if (manual) await page.getByLabel('墨を自分でつける').check()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await paperRect(page)
})

test('にじみとかすれのある線も、取り消して戻すと同じ絵になる', async ({ page }) => {
  await setInk(page, { 墨の濃さ: 40, かすれ: 80, にじみ: 80 })
  // 大きさの違う画を混ぜる。作業領域に残った前の画が混ざると、描き直したときに絵が変わる
  await drawLine(page, 250)
  await drawLine(page, 255)
  const written = await paperShot(page)
  await page.keyboard.press('Control+z')
  expect((await paperShot(page)).equals(written)).toBe(false)
  await page.keyboard.press('Control+Shift+z')
  expect((await paperShot(page)).equals(written)).toBe(true)
})

test('設定を変えても、書いた線は変わらない', async ({ page }) => {
  await drawLine(page, 250)
  const written = await paperShot(page)
  await setInk(page, { 墨の濃さ: 20, にじみ: 100 })
  expect((await paperShot(page)).equals(written)).toBe(true)
})

test('墨を自分でつけるときは、書くほど減り、取り消すと戻る', async ({ page }) => {
  await setInk(page, {}, true)
  const button = page.getByRole('button', { name: /墨をつける/ })
  await expect(button).toBeDisabled()
  await drawLine(page, 250)
  await expect(button).toBeEnabled()
  const load = async () => Number(/(\d+)%/.exec((await button.getAttribute('aria-label'))!)![1])
  const first = await load()
  await drawLine(page, 300)
  expect(await load()).toBeLessThan(first)
  await page.keyboard.press('Control+z')
  expect(await load()).toBe(first)
  await button.click()
  expect(await load()).toBe(100)
})
