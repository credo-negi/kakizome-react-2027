import { describe, expect, it } from 'vitest'
import { detectCapabilities } from './capabilities'
import { createId } from './id'
import { getPointerSamples } from './pointer'

describe('detectCapabilities', () => {
  it('何も無い環境では、すべて使えないと判定する', () => {
    expect(Object.values(detectCapabilities({}))).toEqual([false, false, false, false, false])
  })

  it('HTTP の Chrome 相当では、欠ける API だけを使えないと判定する', () => {
    const prototype = { getPredictedEvents: 0, altitudeAngle: 0, azimuthAngle: 0 }
    expect(detectCapabilities({ PointerEvent: { prototype }, navigator: {} })).toEqual({
      coalescedEvents: false,
      predictedEvents: true,
      penAngles: true,
      shareFiles: false,
      clipboardImage: false,
    })
  })

  it('canShare が画像を拒む、または例外を投げるなら共有できない', () => {
    const shareFiles = (canShare: () => boolean) =>
      detectCapabilities({ navigator: { canShare } }).shareFiles
    expect(shareFiles(() => true)).toBe(true)
    expect(shareFiles(() => false)).toBe(false)
    expect(shareFiles(() => { throw new TypeError() })).toBe(false)
  })
})

describe('createId', () => {
  it('重複しない UUID v4 を返す', () => {
    const ids = Array.from({ length: 1000 }, createId)
    expect(new Set(ids).size).toBe(1000)
    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    }
  })
})

describe('getPointerSamples', () => {
  type Point = { x: number; getCoalescedEvents?: () => Point[] }

  it('coalesced events があれば、順番どおり全点を返す', () => {
    const points: Point[] = [{ x: 1 }, { x: 2 }, { x: 3 }]
    expect(getPointerSamples<Point>({ x: 3, getCoalescedEvents: () => points })).toEqual(points)
  })

  it('API が無い、または空なら、イベント自身を返す', () => {
    const missing: Point = { x: 1 }
    const empty: Point = { x: 2, getCoalescedEvents: () => [] }
    expect(getPointerSamples(missing)).toEqual([missing])
    expect(getPointerSamples(empty)).toEqual([empty])
  })
})
