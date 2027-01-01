import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { paperRect } from './paperRect.ts'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function write(page: Page) {
  const { x, y, width, height } = await paperRect(page)
  await page.mouse.move(x + width * 0.2, y + height * 0.3)
  await page.mouse.down()
  // 一瞬で動かすと、速すぎる線として極端に細くなる
  for (let i = 1; i <= 8; i++) {
    await page.mouse.move(x + width * (0.2 + 0.05 * i), y + height * (0.3 + 0.00625 * i))
    await page.waitForTimeout(25)
  }
  await page.mouse.up()
  await expect(button(page, '戻す')).toBeEnabled()
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const screen of ['紙だけ', '筆', '墨', '紙', 'その他', 'お手本', '落款', '印を動かす', '名前', '画像で保存・共有'] as const) {
    test(`読み上げと文字の対比に問題が無い: ${screen}(${colorScheme})`, async ({ page, browserName, baseURL }) => {
      test.skip(browserName !== 'chromium' || baseURL!.startsWith('http:'), '結果はブラウザによらない')
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto('/')
      await write(page)
      if (screen === '名前') await button(page, '小筆で名前を書く').click()
      else if (screen !== '紙だけ') {
        const isInMore = screen === 'お手本' || screen === '落款' || screen === '印を動かす'
        await button(page, isInMore ? 'その他' : screen).click()
        if (screen === 'お手本') {
          await button(page, 'お手本をなぞる').click()
          await button(page, '今の字をお手本にする').click()
          await button(page, 'このまま書く').click()
          await expect(button(page, '選んだお手本を消す')).toBeVisible()
        } else if (isInMore) {
          await button(page, '落款を押す').click()
          await page.getByRole('textbox', { name: '印にする字' }).fill('春')
          await expect(button(page, '紙に押す')).toBeEnabled()
          if (screen === '印を動かす') await button(page, '紙に押す').click()
        }
        await expect(page.getByRole('dialog')).toHaveCount(screen === '印を動かす' ? 0 : 1)
        if (screen === '画像で保存・共有') await expect(page.locator('[aria-busy=false]')).toBeVisible()
      }
      await page.waitForTimeout(200)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' / ')}`)).toEqual([])
    })
  }
}

test('取り消しとやり直しの結果を読み上げる', async ({ page }) => {
  await page.goto('/')
  await write(page)
  await write(page)
  await button(page, '戻す').click()
  await expect(page.getByRole('status')).toHaveText('1 画戻しました。残り 1 画')
  await button(page, 'やり直す').click()
  await expect(page.getByRole('status')).toHaveText('やり直しました。全部で 2 画')
})

test('動きを減らす設定でも、シートを開け閉めできる', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, '筆').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 500 })
})

test('描画の仕組みが戻らないときは、開き直すよう伝え、字は残る', async ({ page }) => {
  await page.goto('/')
  await write(page)
  await page.locator('canvas').first().evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
  })
  await expect(page.getByText(/紙を表示できなくなりました/)).toBeVisible()
  await page.getByRole('button', { name: '開き直す' }).click()
  await paperRect(page)
  await expect(button(page, '戻す')).toBeEnabled()
  await expect(page.getByText(/紙を表示できなくなりました/)).toHaveCount(0)
})

test('WebGL2 が無い端末では、理由を伝える', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl2' ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest)
    } as typeof original
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('この端末では紙を表示できません')
  // 紙が無くても、ほかの画面で止まらない
  await button(page, '画像で保存・共有').click()
  await expect(page.getByRole('alert').filter({ hasText: '画像を作れませんでした' })).toBeVisible()
})

test('保存する場所がいっぱいでも書け、空けば残せるようになる', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('', 'QuotaExceededError')
    }
    Object.assign(window, { free: () => (IDBObjectStore.prototype.put = original) })
  })
  await write(page)
  await button(page, 'その他').click()
  await expect(page.getByText(/今は残せません/)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.evaluate(() => (window as unknown as { free: () => void }).free())
  await write(page)
  await page.waitForTimeout(200)
  await page.reload()
  await paperRect(page)
  // 保存に失敗した 1 画も、後からまとめて残る
  await button(page, '戻す').click()
  await expect(page.getByRole('status')).toHaveText('1 画戻しました。残り 1 画')
})

test('思わぬ失敗でも真っ白にせず、白紙で開き直せる', async ({ page }) => {
  await page.goto('/')
  await write(page)
  // 次に開いたときだけ失敗させる
  await page.evaluate(() => sessionStorage.setItem('fail', '1'))
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('fail')) return
    WebGL2RenderingContext.prototype.createProgram = () => {
      throw new Error('テスト用の失敗')
    }
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: '表示できませんでした' })).toBeVisible()
  await expect(page.getByText(/この端末に残っています/)).toBeVisible()
  await page.evaluate(() => sessionStorage.removeItem('fail'))
  page.on('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '白紙で開き直す' }).click()
  await paperRect(page)
  await expect(button(page, '戻す')).toBeDisabled()
})

test('残せていないときは、開き直すと消えると伝える', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('', 'SecurityError')
    }
  })
  await page.goto('/')
  await write(page)
  await page.locator('canvas').first().evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
  })
  await expect(page.getByText(/開き直すと消えます/)).toBeVisible()
})

test('画面を回しても、字が紙の同じ所に残る', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 })
  await page.goto('/')
  await write(page)
  const inkAt = async () => {
    // 描き終わるのを待ってから、紙の 1 点(字の上)の色を画面から読む
    const { x, y, width, height } = await paperRect(page)
    const side = width * 0.03
    const clip = { x: x + width * 0.4 - side / 2, y: y + height * 0.325 - side / 2, width: side, height: side }
    // 向きを変えた直後は、前の位置が残っていて画面の外を指すことがある
    const shot = await page.screenshot({ clip }).catch(() => null)
    if (!shot) return 255
    const png = shot.toString('base64')
    return page.evaluate(async (png) => {
      const image = new Image()
      image.src = `data:image/png;base64,${png}`
      await image.decode()
      const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0, 1, 1)
      return context.getImageData(0, 0, 1, 1).data[0]!
    }, png)
  }
  await expect.poll(inkAt).toBeLessThan(120)
  await page.setViewportSize({ width: 800, height: 400 })
  await expect.poll(inkAt).toBeLessThan(120)
  await page.setViewportSize({ width: 320, height: 568 })
  await expect.poll(inkAt).toBeLessThan(120)
  const toolbar = (await page.getByRole('toolbar').boundingBox())!
  expect(toolbar.x).toBeGreaterThanOrEqual(8)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
