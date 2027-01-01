import { expect, test, type Page } from '@playwright/test'
import { paperRect } from './paperRect.ts'

const openPanel = async (page: Page, name: string) => {
  await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
}
const closePanel = async (page: Page) => {
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}
const sample = (page: Page) => page.getByRole('img', { name: '今の筆と墨で書いた見本' })
const pixels = async (page: Page) => {
  await page.waitForTimeout(120)
  return sample(page).evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
}

/** 傾けたペンで、払いのある線を書く */
async function penStroke(page: Page, target: string, y: number, pressure: number) {
  await page.getByTestId(target).evaluate(
    async (element, { y, pressure }) => {
      const { left, top } = element.getBoundingClientRect()
      const send = (type: string, x: number) =>
        element.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerType: 'pen', pointerId: 1, isPrimary: true, pressure,
            altitudeAngle: 0.6, azimuthAngle: 5, button: type === 'pointermove' ? -1 : 0, buttons: 1,
            clientX: left + x, clientY: top + y,
          }),
        )
      send('pointerdown', 60)
      for (let i = 1; i <= 12; i++) {
        await new Promise((resolve) => setTimeout(resolve, 8))
        send('pointermove', 60 + i * 12)
      }
      send('pointerup', 204)
    },
    { y, pressure },
  )
}

test('設定を変えると見本が変わり、閉じて開いても残る', async ({ page }) => {
  await page.goto('/')
  await paperRect(page)
  await openPanel(page, '筆')
  let last = await pixels(page)
  expect(last.length).toBeGreaterThan(5000)
  const changes: [string, () => Promise<void>][] = [
    ['筆の種類', () => page.getByRole('radio', { name: '中筆' }).check()],
    ['太さ', () => page.getByRole('slider', { name: '筆の太さ' }).fill('30')],
    ['向き', () => page.getByRole('slider', { name: '筆先の向き' }).press('PageUp')],
    ['感度', () => page.getByRole('slider', { name: '力の入りやすさ' }).fill('90')],
  ]
  for (const [name, change] of changes) {
    await change()
    const next = await pixels(page)
    expect(next, name).not.toBe(last)
    last = next
  }
  await closePanel(page)
  await openPanel(page, '墨')
  last = await pixels(page)
  for (const [name, value] of [['墨の濃さ', '40'], ['かすれ', '100'], ['にじみ', '100']] as const) {
    await page.getByRole('slider', { name }).fill(value)
    const next = await pixels(page)
    expect(next, name).not.toBe(last)
    last = next
  }
})

test('設定は、読み込み直しても残り、はじめに戻せる', async ({ page }) => {
  await page.goto('/')
  await openPanel(page, '筆')
  await page.getByRole('radio', { name: '小筆' }).check()
  await page.getByRole('slider', { name: '筆の太さ' }).fill('7')
  // 保存を待たずに離れても失われない
  await page.reload()
  await openPanel(page, '筆')
  await expect(page.getByRole('radio', { name: '小筆' })).toBeChecked()
  await expect(page.getByRole('slider', { name: '筆の太さ' })).toHaveValue('7')
  await closePanel(page)

  await openPanel(page, 'その他')
  await page.getByRole('button', { name: '設定をはじめに戻す' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: '戻す', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await closePanel(page)
  await openPanel(page, '筆')
  await expect(page.getByRole('radio', { name: '大筆' })).toBeChecked()
})

test('保存した設定が壊れていても、保存できなくても、書ける', async ({ page }) => {
  await page.addInitScript(() => {
    if (location.search.includes('broken')) localStorage.setItem('kakizome:settings', '{"version":1,"settings":{"brushSizes":{"large":-9}')
    else Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('denied', 'SecurityError') } })
  })
  for (const url of ['/?broken', '/']) {
    await page.goto(url)
    await paperRect(page)
    await penStroke(page, 'stage', 300, 0.6)
    await expect(page.getByRole('button', { name: '戻す', exact: true })).toBeEnabled()
  }
})

test('ペンの傾きを使う設定で、線の形が変わる', async ({ page }) => {
  const shape = async () => {
    await penStroke(page, 'stage', 300, 0.6)
    return page.evaluate(async () => {
      const path = '/src/state/artwork.ts'
      const { useArtwork } = (await import(path)) as { useArtwork: { getState: () => { strokes: { samples: { azimuth: number }[] }[] } } }
      return useArtwork.getState().strokes.at(-1)!.samples[0]!.azimuth
    })
  }
  await page.goto('/')
  await paperRect(page)
  const tilted = await shape()
  await openPanel(page, '筆')
  await page.getByLabel('ペンの傾きを使う').uncheck()
  await closePanel(page)
  expect(await shape()).not.toBeCloseTo(tilted, 2)
})

test('調整ガイドで、力の範囲を合わせる', async ({ page }) => {
  await page.goto('/')
  await openPanel(page, '筆')
  await page.getByRole('button', { name: '自分の力に合わせる' }).click()
  await expect(page.getByRole('heading', { name: '弱い力で線を 3 本' })).toBeVisible()
  const write = async (pressures: number[]) => {
    for (const pressure of pressures) await penStroke(page, 'pressure-pad', 60, pressure)
  }
  await write([0.15, 0.15, 0.15])
  await expect(page.getByRole('heading', { name: '強い力で線を 3 本' })).toBeVisible()
  await write([0.6, 0.6, 0.6])
  await expect(page.getByText('力の範囲を合わせました')).toBeVisible()

  await page.getByRole('button', { name: 'もう一度' }).click()
  await write([0.5, 0.5, 0.5, 0.5, 0.5, 0.5])
  await expect(page.getByText('この端末では力の強さを測れないようです')).toBeVisible()
})

test('筆先の向きを、つまみを回して変えられる', async ({ page }) => {
  await page.goto('/')
  await openPanel(page, '筆')
  const dial = page.getByRole('slider', { name: '筆先の向き' })
  await expect(dial).toHaveAttribute('aria-valuenow', '207')
  await dial.scrollIntoViewIfNeeded()
  const { x, y, width, height } = (await dial.boundingBox())!
  await page.mouse.move(x + width * 0.1, y + height / 2)
  await page.mouse.down()
  await expect(dial).toHaveAttribute('aria-valuenow', '180')
  await page.mouse.move(x + width / 2, y + height * 0.1, { steps: 5 })
  await page.mouse.up()
  await expect(dial).toHaveAttribute('aria-valuetext', '上')
})
