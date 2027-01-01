import { expect, test, type Page } from '@playwright/test'
import { paperRect } from './paperRect.ts'

type Move = { x: number; y: number; pressure?: number }
type PointerKind = 'pen' | 'touch' | 'mouse'

async function send(page: Page, type: string, pointerType: PointerKind, id: number, { x, y, pressure = 0.5 }: Move) {
  await page.getByTestId('stage').evaluate(
    (stage, { type, pointerType, id, x, y, pressure }) => {
      const { left, top } = stage.getBoundingClientRect()
      stage.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true, cancelable: true, pointerType, pointerId: id, isPrimary: true, pressure,
          button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, clientX: left + x, clientY: top + y,
        }),
      )
    },
    { type, pointerType, id, x, y, pressure },
  )
}

/** 1 画を書く。実際の間隔に近づけるため、ページの中で時間を空けて送る */
async function write(page: Page, pointerType: PointerKind, from: Move, to: Move) {
  await page.getByTestId('stage').evaluate(
    async (stage, { pointerType, from, to }) => {
      const { left, top } = stage.getBoundingClientRect()
      const send = (type: string, t: number, pressure: number) =>
        stage.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true, cancelable: true, pointerType, pointerId: 1, isPrimary: true, pressure,
            button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1,
            clientX: left + from.x + (to.x - from.x) * t, clientY: top + from.y + (to.y - from.y) * t,
          }),
        )
      send('pointerdown', 0, 0.3)
      for (let i = 1; i <= 10; i++) {
        await new Promise((resolve) => setTimeout(resolve, 6))
        send('pointermove', i / 10, 0.3 + 0.04 * i)
      }
      send('pointerup', 1, 0)
    },
    { pointerType, from, to },
  )
}

/** 紙の部分だけの画像。ボタンの状態の違いを含めない */
async function paperShot(page: Page) {
  // 書き終えた線が確定し、画面に出るのを待つ
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
  })
  return page.screenshot({ clip: await paperRect(page) })
}

/** 紙の上の、墨の付いた画素の割合 */
async function inkRatio(page: Page) {
  const { x, y, width, height } = await paperRect(page)
  const image = await page.getByTestId('stage').screenshot()
  return page.evaluate(
    async ({ data, clip, viewport }) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      const context = canvas.getContext('2d')!
      context.drawImage(bitmap, 0, 0)
      const scale = bitmap.width / viewport
      const area = context.getImageData(clip.x * scale, clip.y * scale, clip.width * scale, clip.height * scale).data
      let dark = 0
      for (let i = 0; i < area.length; i += 4) if (area[i]! < 90) dark++
      return dark / (area.length / 4)
    },
    { data: image.toString('base64'), clip: { x, y, width, height }, viewport: page.viewportSize()!.width },
  )
}

const undo = (page: Page) => page.getByRole('button', { name: '戻す', exact: true })
const redo = (page: Page) => page.getByRole('button', { name: 'やり直す' })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await paperRect(page)
  await expect(page.locator('html')).toHaveAttribute('data-icons-ready', '')
})

for (const kind of ['pen', 'touch', 'mouse'] as const) {
  test(`${kind} で書け、取り消しとやり直しで元の絵に戻る`, async ({ page }) => {
    expect(await inkRatio(page)).toBe(0)
    await write(page, kind, { x: 100, y: 300 }, { x: 260, y: 290 })
    await write(page, kind, { x: 180, y: 220 }, { x: 180, y: 400 })
    expect(await inkRatio(page)).toBeGreaterThan(0.005)
    const written = await paperShot(page)

    await undo(page).click()
    const one = await inkRatio(page)
    await undo(page).click()
    expect(await inkRatio(page)).toBe(0)
    await expect(undo(page)).toBeDisabled()
    await redo(page).click()
    expect(await inkRatio(page)).toBeCloseTo(one, 4)
    await redo(page).click()
    await expect(redo(page)).toBeDisabled()
    expect((await paperShot(page)).equals(written)).toBe(true)
  })
}

test('たくさん書いた後でも、取り消しが正しく戻る', async ({ page }) => {
  const shots = new Map<number, Buffer>()
  for (let i = 0; i < 24; i++) {
    if (i === 3 || i === 17) shots.set(i, await paperShot(page))
    await write(page, 'pen', { x: 80 + (i % 6) * 40, y: 180 + i * 10 }, { x: 110 + (i % 6) * 40, y: 200 + i * 10 })
  }
  const press = async (key: string, times: number) => {
    for (let i = 0; i < times; i++) await page.keyboard.press(key)
    await page.waitForTimeout(100)
  }
  // 途中の写しから戻す場合と、写しより前の白紙から描き直す場合
  await press('Control+z', 7)
  expect((await paperShot(page)).equals(shots.get(17)!)).toBe(true)
  await press('Control+z', 14)
  expect((await paperShot(page)).equals(shots.get(3)!)).toBe(true)
  await press('Control+Shift+z', 14)
  expect((await paperShot(page)).equals(shots.get(17)!)).toBe(true)
})

test('2 本目の指がすぐ触れたら、線を捨てて拡大になる', async ({ page }) => {
  const before = await paperRect(page)
  await send(page, 'pointerdown', 'touch', 1, { x: 150, y: 300 })
  await send(page, 'pointerdown', 'touch', 2, { x: 230, y: 300 })
  for (let i = 1; i <= 6; i++) {
    await send(page, 'pointermove', 'touch', 1, { x: 150 - i * 8, y: 300 })
    await send(page, 'pointermove', 'touch', 2, { x: 230 + i * 8, y: 300 })
  }
  await send(page, 'pointerup', 'touch', 1, { x: 102, y: 300 })
  await send(page, 'pointerup', 'touch', 2, { x: 278, y: 300 })
  expect((await paperRect(page)).width).toBeGreaterThan(before.width * 1.8)
  await expect(undo(page)).toBeDisabled()
})

test('書いている途中で触れた 2 本目の指は、無視する', async ({ page }) => {
  const before = await paperRect(page)
  await send(page, 'pointerdown', 'touch', 1, { x: 100, y: 300 })
  for (let i = 1; i <= 8; i++) {
    await send(page, 'pointermove', 'touch', 1, { x: 100 + i * 12, y: 300 })
    await page.waitForTimeout(20)
  }
  await send(page, 'pointerdown', 'touch', 2, { x: 250, y: 500 })
  await send(page, 'pointermove', 'touch', 2, { x: 350, y: 600 })
  await send(page, 'pointermove', 'touch', 1, { x: 220, y: 310 })
  await send(page, 'pointerup', 'touch', 1, { x: 220, y: 310 })
  await send(page, 'pointerup', 'touch', 2, { x: 350, y: 600 })
  await expect(undo(page)).toBeEnabled()
  await undo(page).click()
  await expect(undo(page)).toBeDisabled()
  expect(await paperRect(page)).toEqual(before)
})

test('ペンを使い始めると、手のひらや指では線が付かない', async ({ page }) => {
  // ペンより先に触れた手のひらの線は捨てる
  await send(page, 'pointerdown', 'touch', 5, { x: 300, y: 500 })
  await send(page, 'pointermove', 'touch', 5, { x: 320, y: 520 })
  await write(page, 'pen', { x: 100, y: 300 }, { x: 220, y: 300 })
  await send(page, 'pointerup', 'touch', 5, { x: 320, y: 520 })
  await write(page, 'touch', { x: 100, y: 400 }, { x: 220, y: 400 })
  await undo(page).click()
  await expect(undo(page)).toBeDisabled()

  await page.getByRole('button', { name: '筆', exact: true }).click()
  await page.getByRole('switch', { name: 'ペンを使っていても指で書く' }).or(page.getByRole('checkbox', { name: 'ペンを使っていても指で書く' })).check()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await write(page, 'touch', { x: 100, y: 400 }, { x: 220, y: 400 })
  await expect(undo(page)).toBeEnabled()
})

test('紙の外だけをなぞった線は、取り消しの対象にならない', async ({ page }) => {
  await write(page, 'pen', { x: 60, y: 6 }, { x: 200, y: 6 })
  await expect(undo(page)).toBeDisabled()
})

test('書いた字があるとき、紙を替える前に確かめる', async ({ page }) => {
  await write(page, 'pen', { x: 100, y: 300 }, { x: 220, y: 300 })
  await page.getByRole('button', { name: '紙', exact: true }).click()
  const paper = page.getByRole('radio', { name: /八つ切/ })
  await paper.click()
  await expect(page.getByRole('alertdialog')).toContainText('書いた字を消しますか?')
  await page.getByRole('button', { name: 'やめる' }).click()
  await expect(paper).not.toBeChecked()
  await paper.click()
  await page.getByRole('button', { name: '消して替える' }).click()
  await expect(paper).toBeChecked()
  await expect(page.getByRole('button', { name: '新しい紙にする' })).toBeDisabled()
})

test('書いている間に、React が描き直されない', async ({ page }) => {
  await send(page, 'pointerdown', 'pen', 1, { x: 100, y: 300 })
  await page.evaluate(() => {
    const changes: string[] = []
    Object.assign(window, { changes })
    new MutationObserver((records) => {
      for (const { type, attributeName } of records) if (attributeName !== 'data-paper-rect') changes.push(`${type}:${attributeName}`)
    }).observe(document.body, { subtree: true, childList: true, attributes: true })
  })
  for (let i = 1; i <= 10; i++) {
    await send(page, 'pointermove', 'pen', 1, { x: 100 + i * 10, y: 300 })
    await page.waitForTimeout(16)
  }
  expect(await page.evaluate(() => (window as unknown as { changes: string[] }).changes)).toEqual([])
  await send(page, 'pointerup', 'pen', 1, { x: 200, y: 300 })
})

test('素早く続けて書いても、ボタンなどの文字が選ばれない', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'その他', exact: true }).click()
  await page.getByRole('heading', { name: '書きかけの字' }).dblclick()
  expect(await page.evaluate(() => getSelection()!.toString().trim())).toBe('')
  // 入力欄では選べる
  await page.getByRole('button', { name: '落款を押す' }).click()
  const field = page.getByRole('textbox', { name: '印にする字' })
  await field.fill('初春')
  await field.selectText()
  expect(await field.evaluate((input: HTMLInputElement) => input.selectionEnd! - input.selectionStart!)).toBe(2)

  // 紙の上では、ブラウザのタッチの動作を始めさせず、入力欄からも抜ける
  await field.focus()
  const isPrevented = await page.getByTestId('stage').evaluate((stage) =>
    ['touchstart', 'touchmove', 'touchend'].map((type) => !stage.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }))),
  )
  expect(isPrevented).toEqual([true, true, true])
  await expect(field).not.toBeFocused()
})
