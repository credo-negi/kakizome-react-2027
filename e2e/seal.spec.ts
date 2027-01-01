import { expect, test, type Page } from '@playwright/test'
import { paperRect } from './paperRect.ts'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function write(page: Page, y = 0.5) {
  const stage = (await page.getByTestId('stage').boundingBox())!
  const at = (x: number) => [stage.x + stage.width * x, stage.y + stage.height * y] as const
  await page.mouse.move(...at(0.35))
  await page.mouse.down()
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(...at(0.35 + 0.03 * i))
    await page.waitForTimeout(20)
  }
  await page.mouse.up()
}

/** 紙に対する割合で、朱の画素の中心と数を調べる */
async function findSeal(page: Page) {
  await page.waitForTimeout(150)
  const clip = await paperRect(page)
  const png = (await page.screenshot({ clip })).toString('base64')
  return redOf(page, `data:image/png;base64,${png}`)
}

function redOf(page: Page, url: string) {
  return page.evaluate(async (url) => {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 550 })
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0, 400, 550)
    const { data } = context.getImageData(0, 0, 400, 550)
    let [count, x, y] = [0, 0, 0]
    for (let i = 0; i < 400 * 550; i++) {
      if (data[i * 4]! - data[i * 4 + 2]! < 90) continue
      count++
      x += i % 400
      y += Math.floor(i / 400)
    }
    return { count, x: x / count / 400, y: y / count / 550 }
  }, url)
}

async function stamp(page: Page, text: string) {
  await button(page, 'その他').click()
  await button(page, '落款を押す').click()
  await page.getByRole('textbox', { name: '印にする字' }).fill(text)
  await button(page, '紙に押す').click()
  await expect(page.getByRole('toolbar', { name: '落款' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

const scaleOf = async (page: Page) => (await paperRect(page)).width

test('1 回の操作で小筆に替わって名前の欄へ拡大し、戻せる', async ({ page }) => {
  await page.goto('/')
  const before = await paperRect(page)
  await button(page, '小筆で名前を書く').click()
  await expect.poll(() => scaleOf(page)).toBeGreaterThan(before.width * 1.5)
  const zoomed = await paperRect(page)
  const stage = (await page.getByTestId('stage').boundingBox())!
  // 紙の左下が見えている
  expect(zoomed.x).toBeGreaterThanOrEqual(stage.x)
  expect(zoomed.y + zoomed.height).toBeLessThanOrEqual(stage.y + stage.height)
  await write(page)

  await button(page, '筆').click()
  await page.getByRole('slider', { name: '筆の太さ' }).fill('9')
  await expect(page.getByText('名前用の小筆の設定です')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await write(page, 0.6)

  await button(page, '名前を書き終える').click()
  await expect.poll(() => scaleOf(page)).toBeCloseTo(before.width, 0)
  await write(page, 0.3)
  const path = '/src/state/artwork.ts'
  const strokes = await page.evaluate(async (path) => {
    const { useArtwork } = (await import(path)) as { useArtwork: { getState: () => { strokes: { layer: string; brush: { size: number } }[] } } }
    return useArtwork.getState().strokes.map(({ layer, brush }) => [layer, brush.size])
  }, path)
  expect(strokes).toEqual([['name', 6], ['name', 9], ['main', 22]])
})

test('印を押し、動かす・回す・大きさを変える・消す・戻すができる', async ({ page }) => {
  await page.goto('/')
  await paperRect(page)
  await stamp(page, '初春')
  await expect(button(page, '画像で保存・共有')).toHaveCount(0)
  const tool = (name: string) => page.getByRole('toolbar', { name: '落款' }).getByRole('button', { name, exact: true })

  // 紙のどこからでも引いて動かせ、字は書かれない
  await button(page, '全体を表示').click()
  await expect(button(page, '全体を表示')).toHaveCount(0)
  const before = await findSeal(page)
  expect(before.count).toBeGreaterThan(200)
  expect(before.x).toBeLessThan(0.3)
  expect(before.y).toBeGreaterThan(0.8)
  const rect = await paperRect(page)
  await page.mouse.move(rect.x + rect.width * 0.3, rect.y + rect.height * 0.7)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * 0.7, rect.y + rect.height * 0.4, { steps: 5 })
  await page.mouse.up()
  const moved = await findSeal(page)
  expect(moved.x - before.x).toBeCloseTo(0.4, 1)
  expect(moved.y - before.y).toBeCloseTo(-0.3, 1)

  for (let i = 0; i < 4; i++) await tool('大きく').click()
  expect((await findSeal(page)).count).toBeGreaterThan(moved.count * 1.2)
  await tool('戻す').click()
  expect((await findSeal(page)).count).toBeCloseTo(moved.count, -2)
  await tool('右回り').click()
  await expect(page.getByRole('status').filter({ hasText: '向き 5°' })).toBeAttached()

  await page.getByTestId('stage').focus()
  await page.keyboard.press('Shift+ArrowLeft')
  expect((await findSeal(page)).x).toBeLessThan(moved.x - 0.02)

  await tool('消す').click()
  await expect(page.getByRole('toolbar', { name: '道具' })).toBeVisible()
  expect((await findSeal(page)).count).toBe(0)
  await button(page, '戻す').click()
  expect((await findSeal(page)).count).toBeGreaterThan(200)
})

test('印は開き直しても同じ形で残り、書き出した画像に入る', async ({ page }) => {
  await page.goto('/')
  await paperRect(page)
  await stamp(page, '初春の光')
  await button(page, 'できた').click()
  const shape = () =>
    page.evaluate(async (path) => {
      const { useArtwork } = (await import(path)) as { useArtwork: { getState: () => { seals: { mask: Uint8Array; seed: number }[] } } }
      return useArtwork.getState().seals.map(({ mask, seed }) => `${seed} ${mask.join('')}`)
    }, '/src/state/artwork.ts')
  const before = await shape()
  expect(before).toHaveLength(1)
  await page.waitForTimeout(500)
  // 書体が無い端末で開いても、押した時点の形のまま
  await page.route(/family=Yuji/, (route) => route.abort())
  await page.reload()
  await expect.poll(async () => (await findSeal(page)).count).toBeGreaterThan(200)
  expect(await shape()).toEqual(before)

  await button(page, '画像で保存・共有').click()
  const picture = page.locator('[aria-busy=false] > img')
  await expect(picture).toBeVisible()
  const seal = await redOf(page, (await picture.getAttribute('src'))!)
  expect(seal.count).toBeGreaterThan(200)
  expect(seal.x).toBeLessThan(0.3)
  expect(seal.y).toBeGreaterThan(0.8)
})
