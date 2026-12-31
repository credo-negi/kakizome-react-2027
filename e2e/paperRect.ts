import type { Page } from '@playwright/test'

/** 動きが止まるのを待って、紙の画面上の位置(CSS px)を読む。動いている間は属性が無い */
export async function paperRect(page: Page) {
  const value = await page.locator('canvas[data-paper-rect]').getAttribute('data-paper-rect')
  const [x, y, width, height] = value!.split(' ').map(Number) as [number, number, number, number]
  return { x, y, width, height }
}
