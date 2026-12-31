import { describe, expect, it } from 'vitest'
import { EI, HANDS, playHand } from '../fixtures/hands'
import type { Sample } from '../types'
import { BrushTip, dabsOf, loadAfter } from './BrushTip'
import { applyRelease } from './release'

const brush = { size: 20, angle: (225 * Math.PI) / 180 }
const ink = { density: 1, load: 1, dryness: 0.5, bleed: 0 }
const dabs = (samples: readonly Sample[]) => dabsOf({ brush, ink, samples })
const still = { azimuth: Math.PI / 4, altitude: 1 }
const samplesOf = (hand: Parameters<typeof playHand>[0], hz = 120): Sample[] =>
  playHand(hand, hz).map((point) => ({ ...point, ...still }))
const at = (x: number, y: number, t: number, pressure = 0.5): Sample => ({ x, y, t, pressure, ...still })
const isFiniteDab = (dab: object) => Object.values(dab).every(Number.isFinite)

describe('BrushTip', () => {
  it('同じ点の列からは、必ず同じ形ができる', () => {
    for (const hand of EI) expect(dabs(samplesOf(hand))).toEqual(dabs(samplesOf(hand)))
  })

  it('途中で何度表示しても、できあがりは変わらない', () => {
    const samples = samplesOf(HANDS.左はらい)
    const tip = new BrushTip(brush, ink)
    const parts = samples.flatMap((sample) => {
      const settled = tip.add(sample)
      tip.preview([{ ...sample, x: sample.x + 5 }])
      return settled
    })
    parts.push(...tip.finish())
    expect(parts).toEqual(dabs(samples))
  })

  it('仮の表示は、書いている点まで届く', () => {
    const tip = new BrushTip(brush, ink)
    for (const sample of [at(0, 0, 0), at(10, 0, 10), at(20, 0, 20)]) tip.add(sample)
    expect(tip.preview().at(-1)!.x).toBeGreaterThan(18)
    expect(tip.preview([at(26, 0, 28)]).at(-1)!.x).toBeGreaterThan(24)
  })

  it('1 点だけでも跡が残る', () => {
    expect(dabs([at(5, 5, 0)])).toHaveLength(1)
  })

  it.each([
    ['筆圧 0', [at(0, 0, 0, 0), at(5, 5, 10, 0), at(9, 9, 20, 0)]],
    ['同じ位置が続く', [at(3, 3, 0, 0.1), at(3, 3, 0, 0.5), at(3, 3, 0, 0.9), at(3, 3, 0, 0.9)]],
    ['極端に速い', [at(0, 0, 0), at(5000, -9000, 1), at(0, 0, 2), at(8000, 8000, 3)]],
    ['引き返す', [at(0, 0, 0), at(20, 0, 10), at(0, 0, 20), at(20, 0, 30)]],
  ])('%s でも、壊れた値を出さない', (_, samples) => {
    const made = dabs(samples)
    expect(made.length).toBeGreaterThan(0)
    expect(made.every(isFiniteDab)).toBe(true)
  })

  it('隣り合う形が離れず、線が途切れない', () => {
    for (const hand of [...EI, ...Object.values(HANDS)]) {
      const made = dabs(samplesOf(hand))
      for (let i = 1; i < made.length; i++) {
        const [a, b] = [made[i - 1]!, made[i]!]
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(Math.max(0.6, 0.35 * Math.max(a.radius, b.radius)))
      }
    }
  })

  it('強く押すほど太くなり、筆の太さを超えない', () => {
    const radius = (pressure: number) => dabs([at(0, 0, 0, pressure)])[0]!.radius
    expect(radius(0.2)).toBeLessThan(radius(0.5))
    expect(radius(0.5)).toBeLessThan(radius(1))
    expect(radius(9)).toBe(10)
  })

  it('穂先は、起筆で左上を向き、右へ進むと後ろへ回る', () => {
    const made = dabs(Array.from({ length: 30 }, (_, i) => at(i * 2, 0, i * 8)))
    const [first, last] = [made[0]!, made.at(-1)!]
    expect(first.tipX).toBeLessThan(first.x)
    expect(first.tipY).toBeLessThan(first.y)
    expect(last.tipX).toBeLessThan(last.x)
    expect(Math.abs(last.tipY - last.y)).toBeLessThan(Math.abs(first.tipY - first.y))
  })

  it('点が半分しか届かなくても、曲線が角張らない', () => {
    const arc = (hz: number): Sample[] => {
      const count = Math.round(0.35 * hz)
      return Array.from({ length: count + 1 }, (_, i) => {
        const angle = (Math.PI * i) / count
        return at(-40 * Math.cos(angle), -40 * Math.sin(angle), (i * 1000) / hz)
      })
    }
    for (const dab of dabs(arc(60))) {
      expect(Math.abs(Math.hypot(dab.x, dab.y) - 40)).toBeLessThan(0.25)
    }
  })
})

describe('墨の減り方', () => {
  const long = (speed: number) => Array.from({ length: 200 }, (_, i) => at(i * 4, 0, (i * 4000) / speed))

  it('長く書くほど墨が減ってかすれ、にじみにくくなる', () => {
    const made = dabs(long(100))
    expect(made[0]!.dryness).toBe(0)
    expect(made.at(-1)!.dryness).toBeGreaterThan(0.4)
    expect(made.at(-1)!.wetness).toBeLessThan(made[0]!.wetness)
    expect(loadAfter({ brush, ink, samples: long(100) })).toBeLessThan(0.1)
  })

  it('速く書くとかすれ、ゆっくり書くとかすれない', () => {
    const middle = (speed: number) => dabs(long(speed).slice(0, 20)).at(-1)!.dryness
    expect(middle(100)).toBe(0)
    expect(middle(900)).toBeGreaterThan(0.3)
  })

  it('かすれを切れば、どれだけ書いてもかすれない', () => {
    const made = dabsOf({ brush, ink: { ...ink, dryness: 0 }, samples: long(900) })
    expect(Math.max(...made.map((dab) => dab.dryness))).toBe(0)
  })
})

describe('applyRelease', () => {
  const line = (pressure = 0.4) => Array.from({ length: 20 }, (_, i) => at(i * 3, 0, i * 8, pressure))

  it('勢いが無ければ、とめ。何も変えない', () => {
    expect(applyRelease(line(), brush, 0)).toEqual(line())
  })

  it('勢いがあれば、離す前から細くし始め、少しだけ延ばして終わる', () => {
    const [before, after] = [line(), applyRelease(line(), brush, 1)]
    expect(after.at(-1)!.pressure).toBeCloseTo(0, 9)
    expect(after.at(-1)!.x - before.at(-1)!.x).toBeCloseTo(12, 5)
    expect(after[19]!.pressure).toBeLessThan(before[19]!.pressure * 0.8)
    expect(after[5]).toEqual(before[5])
    for (let i = 1; i < after.length; i++) expect(after[i]!.pressure).toBeLessThanOrEqual(after[i - 1]!.pressure)
  })

  it('勢いが少し違うだけで、形が急に変わらない', () => {
    const ends = Array.from({ length: 101 }, (_, i) => applyRelease(line(), brush, i / 100).at(-1)!)
    for (let i = 1; i < ends.length; i++) {
      expect(Math.abs(ends[i]!.x - ends[i - 1]!.x)).toBeLessThan(0.5)
      expect(Math.abs(ends[i]!.pressure - ends[i - 1]!.pressure)).toBeLessThan(0.05)
    }
  })

  it('筆圧を抜き終えて離すと、ひげが出ないように、延ばさない', () => {
    expect(applyRelease(line(0.05), brush, 1)).toEqual(line(0.05))
  })

  it('はねで、曲がり角より前の線を細くしない', () => {
    const down = Array.from({ length: 20 }, (_, i) => at(0, i * 3, i * 8, 0.5))
    const flick = Array.from({ length: 5 }, (_, i) => at(-(i + 1) * 3, 57 - (i + 1) * 2, 160 + i * 8, 0.5))
    expect(applyRelease([...down, ...flick], brush, 1).slice(0, 20)).toEqual(down)
  })
})
