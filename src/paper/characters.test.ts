import { describe, expect, it } from 'vitest'
import { placeCharacters, type Adjustment, type InkBox } from './characters'
import { PAPERS, paperSize } from './sizes'
import type { Underlay } from './underlay'

const none: Underlay = { kind: 'none', columns: 2, rows: 3, rules: 5 }
const grid: Underlay = { ...none, kind: 'grid' }
/** 箱いっぱいの字 */
const full = (): InkBox => ({ left: -0.5, top: -0.5, right: 0.5, bottom: 0.5 })
const as = (changes: Partial<Adjustment> = {}): Adjustment => ({ gapX: 0, gapY: 0, size: 1, dx: 0, dy: 0, ...changes })
const hanshi = paperSize('hanshi', false)

describe('placeCharacters', () => {
  it('右の列から、上から下へ置く', () => {
    const [a, b, c] = placeCharacters('初日\n春', hanshi, none, full, as())
    expect(b!.x).toBe(a!.x)
    expect(b!.y).toBeGreaterThan(a!.y)
    expect(c!.x).toBeLessThan(a!.x)
    expect(c!.y).toBe(a!.y)
  })

  it.each(PAPERS.map(({ id }) => id))('%s で、字が紙からはみ出さず重ならない', (id) => {
    for (const landscape of [false, true]) {
      const size = paperSize(id, landscape)
      for (const text of ['春', '謹賀新年', '初春の\n光を浴びて']) {
        const placed = placeCharacters(text, size, none, full, as())
        for (const { x, y, size: side } of placed) {
          expect(x - side / 2).toBeGreaterThan(0)
          expect(y - side / 2).toBeGreaterThan(0)
          expect(x + side / 2).toBeLessThan(size.width)
          expect(y + side / 2).toBeLessThan(size.height)
        }
        for (const [i, a] of placed.entries()) {
          for (const b of placed.slice(i + 1)) expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(a.size)
        }
      }
    }
  })

  it('マス目があれば、マスの中央に入れ、入りきらない分は次の列へ送る', () => {
    const placed = placeCharacters('一二三四五六七八', hanshi, grid, full, as())
    // 2 列 3 行なので 6 字まで
    expect(placed.map(({ char }) => char).join('')).toBe('一二三四五六')
    expect(placed[0]!.x).toBeCloseTo(hanshi.width * 0.5 + (hanshi.width * 0.9) / 4)
    expect(placed[3]!.y).toBe(placed[0]!.y)
  })

  it('長音は横倒しにし、句点は右上へ寄せる', () => {
    const [, bar, stop] = placeCharacters('スー。', hanshi, none, full, as())
    expect(bar!.isRotated).toBe(true)
    expect(stop!.x).toBeGreaterThan(bar!.x)
  })

  it('空白だけなら何も置かない', () => {
    expect(placeCharacters(' \n ', hanshi, none, full, as())).toEqual([])
  })

  it('平たい字の上下を詰め、すき間を揃える', () => {
    const measure = (char: string) => (char === '一' ? { ...full(), top: -0.05, bottom: 0.05 } : full())
    const [a, b, c, d] = placeCharacters('春一日月', hanshi, none, measure, as())
    expect(b!.y - a!.y).toBeLessThan((d!.y - c!.y) * 0.9)
    expect(c!.y - b!.y).toBeCloseTo(b!.y - a!.y)
  })

  it('間隔を広げても紙に収まり、詰めても字の大きさは変わらない', () => {
    const at = (x: number, y: number) => placeCharacters('初春の\n光', hanshi, none, full, as({ gapX: x, gapY: y }))
    const [auto, wide, tight] = [at(0, 0), at(1, 1), at(-0.2, -0.1)]
    const pitch = (placed: typeof auto) => (placed[1]!.y - placed[0]!.y) / placed[0]!.size
    const lead = (placed: typeof auto) => (placed[0]!.x - placed[3]!.x) / placed[0]!.size
    expect(pitch(wide)).toBeCloseTo(pitch(auto) + 1)
    expect(lead(wide)).toBeCloseTo(lead(auto) + 1)
    for (const { x, y, size } of wide) {
      expect(Math.min(x, hanshi.width - x, y, hanshi.height - y)).toBeGreaterThan(size / 2)
    }
    expect(tight[0]!.size).toBe(auto[0]!.size)
    expect(pitch(tight)).toBeLessThan(pitch(auto))
    expect(lead(tight)).toBeLessThan(lead(auto))
  })

  it('字数の同じ列は、字の形が違っても上下の端が揃う', () => {
    const measure = (char: string) => (char === '一' ? { ...full(), top: -0.05, bottom: 0.05 } : full())
    const placed = placeCharacters('春一日\n光月星', hanshi, none, measure, as())
    expect(placed[0]!.y).toBeCloseTo(placed[3]!.y)
    expect(placed[2]!.y).toBeCloseTo(placed[5]!.y)
  })

  it('マス目では、大きさを変えても字の中心がマスの中心から動かない', () => {
    // 右下に寄った字
    const measure = (): InkBox => ({ left: -0.2, top: -0.1, right: 0.5, bottom: 0.5 })
    const centers = (size: number) => placeCharacters('一二三四', hanshi, grid, measure, as({ size }))
    const [cellX, cellY] = [(hanshi.width * 0.9) / 2, (hanshi.height - hanshi.width * 0.1) / 3]
    for (const size of [0.5, 1, 2]) {
      const placed = centers(size)
      expect(placed[0]!.size).toBeCloseTo(centers(1)[0]!.size * size)
      // 墨の範囲と字の箱の間を取るので、0.15 と 0.2 のずれの 7 割を打ち消す
      const middle = placed.map(({ x, y, size: side }) => [x + 0.15 * 0.7 * side, y + 0.2 * 0.7 * side])
      expect(middle[0]![0]).toBeCloseTo(hanshi.width / 2 + cellX / 2)
      expect(middle[0]![1]).toBeCloseTo(hanshi.height / 2 - cellY)
      expect(middle[3]![0]).toBeCloseTo(hanshi.width / 2 - cellX / 2)
    }
  })
})
