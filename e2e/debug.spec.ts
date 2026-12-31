import { expect, test } from '@playwright/test'

test('接続方法に応じて、使える機能を正しく示す', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))

  await page.goto('/?debug')
  const isHttps = testInfo.project.name.endsWith('-https')
  const rows = page.getByTestId('environment')
  await expect(rows.getByText('安全な接続(HTTPS)').locator('..')).toContainText(isHttps ? 'はい' : 'いいえ')
  await expect(rows.getByText('coalesced events').locator('..')).toContainText(isHttps ? '使える' : '使えない')
  expect(errors).toEqual([])
})

test('ペンの筆圧と傾きを読み取る', async ({ page }) => {
  await page.goto('/?debug')
  await page.getByTestId('pad').evaluate((pad) => {
    const send = (type: string, pressure: number) =>
      pad.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true, cancelable: true, isPrimary: true, pointerId: 1,
          pointerType: 'pen', buttons: 1, pressure, tiltX: 30, tiltY: -20,
        }),
      )
    send('pointerdown', 0.2)
    send('pointermove', 0.8)
    send('pointermove', 0.5)
    send('pointerup', 0)
  })
  const reading = page.getByTestId('reading')
  await expect(reading).toContainText('pen')
  await expect(reading).toContainText('0.200 〜 0.800')
  // tiltX/Y は WebKit では 0 のままになる。角度のほうは両方のブラウザで求まる
  await expect(reading).toContainText('56° / 328°')
})

test('えんじ色のテーマになる', async ({ page }) => {
  await page.goto('/')
  const link = page.getByRole('link', { name: 'この端末でできることを調べる' })
  await expect(link).toHaveCSS('background-color', 'rgb(127, 29, 37)')
  await link.click()
  await expect(page.getByRole('heading', { name: '端末の診断' })).toBeVisible()
})
