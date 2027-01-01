import { expect, test, type Page } from '@playwright/test'
import { paperRect } from './paperRect.ts'

const ENJI = 'rgb(127, 29, 37)'

/** 横にはみ出して、画面全体が左右に動いてしまわないか */
async function expectNoSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
}

test('最初の描画から正しい色で、ライブラリの既定の緑が見えない', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = new Set<string>()
    Object.assign(window, { seenColors: seen })
    const watch = () => {
      const root = document.querySelector('#root > *')
      if (root) seen.add(getComputedStyle(root).getPropertyValue('--omr-color-primary').trim())
      requestAnimationFrame(watch)
    }
    new MutationObserver(watch).observe(document, { childList: true, subtree: true })
  })
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await expect(page.getByRole('toolbar', { name: '道具' })).toBeVisible()
  expect(await page.evaluate(() => [...(window as unknown as { seenColors: Set<string> }).seenColors])).toEqual(['#7f1d25'])
})

test('アイコンの読み込みが遅くても、配色と画面はすぐに出る', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('https://fonts.googleapis.com/**', async (route) => {
    await held
    await route.continue()
  })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1b1111')
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(27, 17, 17)')
  await expect(page.locator('canvas[data-paper-rect]')).toBeAttached()
  // 読み込めるまでは、アイコン名の文字を見せない
  const icon = page.locator('.material-symbols-outlined').first()
  await expect(icon).toHaveCSS('visibility', 'hidden')
  release()
  await expect(icon).toHaveCSS('visibility', 'visible')
})

test('端末の設定と、手で選んだ明るさに従う', async ({ page }) => {
  const scheme = () => page.evaluate(() => document.documentElement.dataset.omrColorScheme)
  const themeColor = () => page.locator('meta[name="theme-color"]').getAttribute('content')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  expect(await scheme()).toBe('dark')
  expect(await themeColor()).toBe('#1b1111')

  await page.getByRole('button', { name: 'その他' }).click()
  await page.getByRole('radio', { name: '明るい' }).check()
  expect(await scheme()).toBe('light')
  expect(await themeColor()).toBe('#fff8f7')

  await page.getByRole('radio', { name: '自動' }).check()
  expect(await scheme()).toBe('dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(scheme).toBe('light')
})

for (const [width, height] of [[360, 740], [740, 360], [820, 1180], [1280, 800]] as const) {
  test(`${width}×${height} で、道具が画面に収まり紙と重ならない`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const paper = await paperRect(page)
    expect(paper.width).toBeGreaterThan(100)
    expect(paper.x).toBeGreaterThanOrEqual(0)
    expect(paper.x + paper.width).toBeLessThanOrEqual(width)
    for (const tool of [page.getByRole('toolbar'), page.getByRole('button', { name: '画像で保存・共有' })]) {
      const box = (await tool.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(8)
      expect(box.y).toBeGreaterThanOrEqual(8)
      expect(box.x + box.width).toBeLessThanOrEqual(width - 8)
      expect(box.y + box.height).toBeLessThanOrEqual(height - 8)
      const overlaps =
        paper.x < box.x + box.width && box.x < paper.x + paper.width &&
        paper.y < box.y + box.height && box.y < paper.y + paper.height
      expect(overlaps).toBe(false)
    }
    await expectNoSideScroll(page)
  })
}

test('設定を閉じた直後に、紙に触れられる', async ({ page }) => {
  await page.goto('/')
  const tool = page.getByRole('button', { name: '墨' })
  for (let i = 0; i < 3; i++) {
    await tool.click()
    await expect(page.getByRole('slider', { name: '墨の濃さ' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(tool).toBeFocused()
  }
  const hit = await page.getByTestId('stage').evaluate((stage) => {
    const { x, y, width } = stage.getBoundingClientRect()
    return stage.contains(document.elementFromPoint(x + width / 2, y + 200))
  })
  expect(hit).toBe(true)
})

test('書いている間は、道具が反応しない', async ({ page }) => {
  await page.goto('/')
  const send = (type: string) => page.getByTestId('stage').dispatchEvent(type, { pointerId: 1, isPrimary: true })
  const slot = page.getByRole('toolbar')
  await send('pointerdown')
  await expect(slot).toHaveCSS('pointer-events', 'none')
  await send('pointerup')
  await expect(slot).toHaveCSS('pointer-events', 'auto')
})

test('ツールバーは矢印キーで移動し、使えないボタンを飛ばす', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('筆').focus()
  await page.keyboard.press('ArrowRight')
  await expect(button('墨')).toBeFocused()
  await page.keyboard.press('End')
  await expect(button('その他')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(button('紙')).toBeFocused()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowLeft')
  await expect(button('その他')).toBeFocused()
  await expect(page.locator('[role=toolbar] button[tabindex="0"]')).toHaveCount(1)
})

test('Slider はキーボードと指で動き、単位付きで読み上げる', async ({ page }) => {
  await page.goto('/?gallery')
  const slider = page.getByRole('slider', { name: '筆の太さ' })
  await expect(slider).toHaveAttribute('aria-valuetext', '12 mm')
  await slider.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuetext', '13 mm')
  await slider.press('Home')
  await expect(slider).toHaveValue('2')

  // 見えているつまみをつかみ、右端まで動かす
  const handle = (await slider.locator('xpath=../span[2]').boundingBox())!
  const track = (await slider.locator('..').boundingBox())!
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await expect(slider).toHaveValue('2')
  await page.mouse.move(track.x + track.width - 2, handle.y + 20, { steps: 5 })
  await page.mouse.up()
  await expect(slider).toHaveValue('40')
})

test('ChoiceGroup は矢印キーで選べる', async ({ page }) => {
  await page.goto('/?gallery')
  const option = (name: string) => page.getByRole('group', { name: '筆の種類' }).getByRole('radio', { name })
  await expect(option('大筆')).toBeChecked()
  await option('大筆').press('ArrowRight')
  await expect(option('中筆')).toBeChecked()
})

test('アイコンがすべて読み込まれ、横にはみ出さない', async ({ page }) => {
  await page.goto('/?gallery')
  await expect(page.getByRole('button', { name: '保存する' }).first()).toHaveCSS('background-color', ENJI)
  await expectNoSideScroll(page)
  await expect(page.locator('html')).toHaveAttribute('data-icons-ready', '')
  // 読み込めたアイコンは 1 文字分の幅になり、読み込めないと名前の長さになる
  const wide = await page.evaluate(async () => {
    const url = decodeURIComponent(document.querySelector<HTMLLinkElement>('link[href*="icon_names"]')!.href)
    const names = new Set(/icon_names=([^&]+)/.exec(url)![1]!.split(','))
    for (const icon of document.querySelectorAll('.material-symbols-outlined')) names.add(icon.textContent!)
    return [...names].filter((name) => {
      const probe = document.createElement('span')
      probe.className = 'material-symbols-outlined'
      probe.style.cssText = 'position:absolute;font-size:24px'
      probe.textContent = name
      document.body.append(probe)
      const { width } = probe.getBoundingClientRect()
      probe.remove()
      return width > 25
    })
  })
  expect(wide).toEqual([])
})
