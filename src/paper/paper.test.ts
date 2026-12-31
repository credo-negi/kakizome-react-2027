import { describe, expect, it } from 'vitest'
import { PAPERS, paperSize } from './sizes'
import { guideLines, MAX_COLUMNS, rowRange, type Underlay } from './underlay'
import { clampView, fitView, pinchView, resistView, toPaper, toScreen, zoomView } from './viewport'

const area = { left: 24, top: 16, width: 312, height: 628 }
const hanshi = paperSize('hanshi', false)

describe('表示の変換', () => {
  it('画面と紙の座標を往復しても元に戻る', () => {
    const view = { scale: 1.7, x: -31, y: 42 }
    const point = { x: 123.4, y: 567.8 }
    const back = toScreen(view, toPaper(view, point))
    expect(back.x).toBeCloseTo(point.x, 9)
    expect(back.y).toBeCloseTo(point.y, 9)
  })

  it.each(PAPERS.flatMap(({ id }) => [[id, false], [id, true]] as const))('%s(横向き: %s)の全体が範囲の中央に収まる', (id, isLandscape) => {
    const paper = paperSize(id, isLandscape)
    const view = fitView(paper, area)
    const [width, height] = [paper.width * view.scale, paper.height * view.scale]
    expect(width).toBeLessThanOrEqual(area.width + 1e-9)
    expect(height).toBeLessThanOrEqual(area.height + 1e-9)
    expect(view.x + width / 2).toBeCloseTo(area.left + area.width / 2, 6)
    expect(view.y + height / 2).toBeCloseTo(area.top + area.height / 2, 6)
  })

  it('2 本指の間にあった紙の位置が、指と一緒に動く', () => {
    const start = zoomView(fitView(hanshi, area), 3, { x: 180, y: 330 }, hanshi, area)
    const from = { center: { x: 180, y: 330 }, distance: 100 }
    const to = { center: { x: 190, y: 320 }, distance: 130 }
    const view = pinchView(start, from, to, hanshi, area)
    expect(view.scale).toBeCloseTo(start.scale * 1.3, 9)
    const anchor = toPaper(start, from.center)
    const now = toPaper(view, to.center)
    expect(now.x).toBeCloseTo(anchor.x, 6)
    expect(now.y).toBeCloseTo(anchor.y, 6)
  })

  it('指が同じ位置に重なっても壊れない', () => {
    const start = fitView(hanshi, area)
    const point = { center: { x: 180, y: 330 }, distance: 0 }
    const view = pinchView(start, point, point, hanshi, area)
    expect(Object.values(view).every(Number.isFinite)).toBe(true)
    expect(view.scale).toBeGreaterThan(0)
  })

  it('上限を超えて広げている間も、指の間の位置を保つ', () => {
    const start = zoomView(fitView(hanshi, area), 100, { x: 180, y: 330 }, hanshi, area)
    const center = { x: 180, y: 330 }
    const view = pinchView(start, { center, distance: 100 }, { center, distance: 200 }, hanshi, area)
    expect(view.scale).toBeGreaterThan(8)
    expect(view.scale).toBeLessThan(16)
    expect(toPaper(view, center).x).toBeCloseTo(toPaper(start, center).x, 6)
  })

  it('範囲の外へは重く動き、離すと隙間のない位置へ戻る', () => {
    const start = zoomView(fitView(hanshi, area), 3, { x: 180, y: 330 }, hanshi, area)
    const pulled = resistView({ ...start, x: start.x + 5000 }, hanshi, area)
    expect(pulled.x).toBeGreaterThan(area.left)
    expect(pulled.x).toBeLessThan(start.x + 5000)
    expect(clampView(pulled, hanshi, area).x).toBe(area.left)
  })

  it('全体表示より小さく、また上限より大きくはならない', () => {
    const fit = fitView(hanshi, area)
    expect(zoomView(fit, 0.1, { x: 0, y: 0 }, hanshi, area)).toEqual(fit)
    expect(zoomView(fit, 1000, { x: 0, y: 0 }, hanshi, area).scale).toBe(8)
  })
})

describe('下敷き', () => {
  const base: Underlay = { kind: 'grid', columns: 1, rows: 4, rules: 5 }

  it.each(PAPERS.map(({ id }) => id))('%s のマス目は、どの列数でも紙に収まり、細長くなりすぎない', (id) => {
    for (const isLandscape of [false, true]) {
      const size = paperSize(id, isLandscape)
      for (let columns = 1; columns <= MAX_COLUMNS; columns++) {
        const { min, max, best } = rowRange(size, columns)
        expect(min).toBeGreaterThanOrEqual(1)
        expect(min).toBeLessThanOrEqual(best)
        expect(best).toBeLessThanOrEqual(max)
        for (const line of guideLines(size, { ...base, columns, rows: 999 })) {
          expect(Math.min(line.x1, line.y1)).toBeGreaterThan(0)
          expect(line.x2).toBeLessThan(size.width)
          expect(line.y2).toBeLessThan(size.height)
        }
      }
    }
  })

  it('2 列 × 2 字は、縦 3 本と横 3 本の線になる', () => {
    expect(rowRange(hanshi, 2)).toMatchObject({ min: 2, best: 3 })
    expect(guideLines(hanshi, { ...base, columns: 2, rows: 2 })).toHaveLength(6)
  })

  it('なしは線を引かず、縦罫は行数 + 1 本の縦線を引く', () => {
    expect(guideLines(hanshi, { ...base, kind: 'none' })).toEqual([])
    expect(guideLines(hanshi, { ...base, kind: 'rules' }).filter((l) => l.x1 === l.x2)).toHaveLength(6)
  })
})
