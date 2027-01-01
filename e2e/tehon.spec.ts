import { expect, test, type Page } from '@playwright/test'
import { paperRect } from './paperRect.ts'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function write(page: Page, yRatio = 0.3) {
  const { x, y, width, height } = await paperRect(page)
  await page.mouse.move(x + width * 0.25, y + height * yRatio)
  await page.mouse.down()
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x + width * (0.25 + 0.06 * i), y + height * yRatio)
    await page.waitForTimeout(20)
  }
  await page.mouse.up()
}

async function openPanel(page: Page) {
  await button(page, 'その他').click()
  await button(page, 'お手本をなぞる').click()
  await expect(page.getByRole('heading', { name: 'お手本', exact: true })).toBeVisible()
}

async function closePanel(page: Page) {
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

/** 紙の一部の、朱らしさ(赤と青の差)の最大と、最も暗い明るさ */
async function look(page: Page, [left, top, right, bottom] = [0.05, 0.05, 0.95, 0.95]) {
  await page.waitForTimeout(150)
  const { x, y, width, height } = await paperRect(page)
  const clip = { x: x + width * left!, y: y + height * top!, width: width * (right! - left!), height: height * (bottom! - top!) }
  const png = (await page.screenshot({ clip })).toString('base64')
  return page.evaluate(async (png) => {
    const image = new Image()
    image.src = `data:image/png;base64,${png}`
    await image.decode()
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    let [red, dark] = [0, 255]
    for (let i = 0; i < data.length; i += 4) {
      red = Math.max(red, data[i]! - data[i + 2]!)
      dark = Math.min(dark, data[i]!)
    }
    return { red, dark }
  }, png)
}

test('自分の字をお手本にして、新しい紙でなぞり、隠せる。画像には入らない', async ({ page }) => {
  await page.goto('/')
  await write(page)
  await openPanel(page)
  await button(page, '今の字をお手本にする').click()
  await button(page, '新しい紙にする').click()
  await expect(page.getByRole('radio', { name: /半紙 1 画/ })).toBeChecked()
  await closePanel(page)
  await expect(button(page, '戻す')).toBeDisabled()
  const shown = await look(page)
  expect(shown.red).toBeGreaterThan(40)
  expect(shown.dark).toBeGreaterThan(150)

  await button(page, 'お手本を隠す').click()
  expect((await look(page)).red).toBeLessThan(30)
  await button(page, 'お手本を見せる').click()

  // 読み込み直しても残り、なぞった字はお手本の上に出る
  await page.waitForTimeout(400)
  await page.reload()
  await expect.poll(async () => (await look(page)).red).toBeGreaterThan(40)
  await write(page, 0.6)
  expect((await look(page)).dark).toBeLessThan(60)

  await button(page, '画像で保存・共有').click()
  const picture = page.locator('[aria-busy=false] > img')
  await expect(picture).toBeVisible()
  const red = await picture.evaluate((image: HTMLImageElement) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 550 })
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0, 400, 550)
    const { data } = context.getImageData(0, 0, 400, 550)
    let red = 0
    for (let i = 0; i < data.length; i += 4) red = Math.max(red, data[i]! - data[i + 2]!)
    return red
  })
  expect(red).toBeLessThan(30)
})

test('筆順を、続けてでも 1 画ずつでも見られる', async ({ page }) => {
  await page.goto('/')
  await write(page)
  await write(page, 0.6)
  await openPanel(page)
  await button(page, '今の字をお手本にする').click()
  await button(page, '新しい紙にする').click()
  await closePanel(page)
  const before = (await look(page)).red
  const count = page.getByRole('group', { name: 'お手本' }).getByRole('status')
  await button(page, '次の 1 画を見る').click()
  await expect(count).toHaveText('1 / 2 画')
  // 見せた 1 画目だけが濃くなる
  expect((await look(page, [0.05, 0.1, 0.95, 0.45])).red).toBeGreaterThan(before + 40)
  expect((await look(page, [0.05, 0.5, 0.95, 0.8])).red).toBeLessThan(before + 15)
  await button(page, '次の 1 画を見る').click()
  await expect(count).toHaveText('2 / 2 画')
  await button(page, '筆順の再生をやめる').click()
  await expect(count).toHaveText('')
  expect((await look(page)).red).toBeLessThan(before + 15)
  await button(page, '筆順を再生する').click()
  await expect(count).toHaveText('2 / 2 画')
})

test('入力した文字をお手本にし、大きさと位置を変えられる', async ({ page }) => {
  await page.goto('/')
  await openPanel(page)
  await page.getByRole('textbox', { name: 'お手本にする文字' }).fill('春')
  await button(page, 'この文字をお手本にする').click()
  await expect(page.getByLabel('お手本を見せる')).toBeChecked()
  await closePanel(page)
  await expect.poll(async () => (await look(page, [0.3, 0.3, 0.7, 0.7])).red).toBeGreaterThan(40)
  await expect(button(page, '筆順を再生する')).toHaveCount(0)

  await openPanel(page)
  await page.getByRole('slider', { name: '大きさ' }).fill('30')
  await page.getByRole('slider', { name: '上下の位置' }).fill('-30')
  await closePanel(page)
  expect((await look(page, [0.1, 0.5, 0.9, 0.9])).red).toBeLessThan(30)
  expect((await look(page, [0.3, 0.05, 0.7, 0.35])).red).toBeGreaterThan(40)

  await openPanel(page)
  await button(page, 'お手本をやめる').click()
  await closePanel(page)
  await expect(page.getByRole('group', { name: 'お手本' })).toHaveCount(0)
})

test('文字のお手本は毛筆の書体で見せ、読み込めなければ端末の書体で代えて伝える', async ({ page }) => {
  const choose = async (text: string) => {
    await page.getByRole('textbox', { name: 'お手本にする文字' }).fill(text)
    await button(page, 'この文字をお手本にする').click()
  }
  const isLoaded = () =>
    page.evaluate(() => [...document.fonts].some(({ family, status }) => family.includes('Yuji Syuku') && status === 'loaded'))
  let isOffline = true
  await page.route(/family=Yuji/, (route) => (isOffline ? route.abort() : route.continue()))
  await page.goto('/')
  await openPanel(page)
  await choose('初春')
  await expect(page.getByText('毛筆の書体を読み込めず')).toBeVisible()
  await closePanel(page)
  await expect.poll(async () => (await look(page)).red).toBeGreaterThan(40)
  expect(await isLoaded()).toBe(false)

  // つながったら、選び直すだけで毛筆になる
  isOffline = false
  await openPanel(page)
  await choose('初春')
  await expect.poll(isLoaded).toBe(true)
  await expect(page.getByText('毛筆の書体を読み込め')).toHaveCount(0)
  await choose('春𓀀')
  await expect(page.getByText('「𓀀」は毛筆の書体に無い')).toBeVisible()
})

test('文字の間隔は自動で揃い、上下と左右を変えて自動に戻せる', async ({ page }) => {
  await page.goto('/')
  await openPanel(page)
  await page.getByRole('textbox', { name: 'お手本にする文字' }).fill('一一\n一一')
  await button(page, 'この文字をお手本にする').click()
  const [vertical, horizontal] = ['文字の上下の間隔', '列の左右の間隔'].map((name) => page.getByRole('slider', { name }))
  await expect(vertical!).toHaveAttribute('aria-valuetext', '自動')
  await closePanel(page)
  const middle: [number, number, number, number] = [0.47, 0.1, 0.53, 0.9]
  await expect.poll(async () => (await look(page)).red).toBeGreaterThan(40)

  await openPanel(page)
  await vertical!.fill('100')
  await horizontal!.fill('-30')
  await expect(vertical!).toHaveAttribute('aria-valuetext', '自動 + 100%')
  await closePanel(page)
  // 列を詰めると、紙の中央のすぐ近くまで字が来る
  const tight = await look(page, middle)
  await openPanel(page)
  await horizontal!.fill('100')
  await closePanel(page)
  expect((await look(page, middle)).red).toBeLessThan(30)
  expect(tight.red).toBeGreaterThan(40)

  await openPanel(page)
  await button(page, '間隔を自動に戻す').click()
  await expect(vertical!).toHaveAttribute('aria-valuetext', '自動')
  await expect(horizontal!).toHaveAttribute('aria-valuetext', '自動')
})

test('画像をお手本にし、外へ送らず、読めない画像は断る', async ({ page }) => {
  await page.goto('/')
  await paperRect(page)
  const sent: string[] = []
  page.on('request', (request) => request.method() !== 'GET' && sent.push(request.url()))
  const png = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 300, height: 400 })
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 300, 400)
    context.fillStyle = '#000'
    context.fillRect(100, 150, 100, 100)
    return canvas.toDataURL('image/png').split(',')[1]!
  })
  await openPanel(page)
  const input = page.getByLabel('お手本にする画像')
  await input.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('壊れた画像') })
  await expect(page.getByText('この画像は読めませんでした')).toBeVisible()
  await input.setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await expect(page.getByLabel('お手本を見せる')).toBeChecked()
  await page.waitForTimeout(400)
  await page.reload()
  // 黒い四角が薄く見え、写真の白い所は紙のまま
  await expect.poll(async () => (await look(page, [0.4, 0.45, 0.6, 0.55])).dark).toBeLessThan(200)
  expect((await look(page, [0.1, 0.1, 0.25, 0.25])).dark).toBeGreaterThan(225)
  expect(sent).toEqual([])
})

test('お手本の無い版で保存した書きかけも、そのまま開ける', async ({ page }) => {
  await page.goto('/')
  await write(page)
  await page.waitForTimeout(600)
  await page.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '' }))
  await page.goto('/blank')
  const count = await page.evaluate(async () => {
    const done = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    const now = await done(indexedDB.open('kakizome'))
    const tx = now.transaction(['draft', 'strokes'])
    const [draft, strokes] = await Promise.all([done(tx.objectStore('draft').get('current')), done(tx.objectStore('strokes').getAll())])
    now.close()
    await done(indexedDB.deleteDatabase('kakizome'))
    const request = indexedDB.open('kakizome', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('draft').put(draft, 'current')
      const store = request.result.createObjectStore('strokes', { keyPath: 'id' })
      for (const stroke of strokes) store.put(stroke)
    }
    ;(await done(request)).close()
    return strokes.length
  })
  expect(count).toBe(1)
  await page.goto('/')
  await expect.poll(async () => (await look(page)).dark).toBeLessThan(60)
  await openPanel(page)
  await button(page, '今の字をお手本にする').click()
  await expect(button(page, '新しい紙にする')).toBeVisible()
})
