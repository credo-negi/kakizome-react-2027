import { describe, expect, it } from 'vitest'
import { dabsOf } from '../engine/brush/BrushTip'
import type { BrushParams } from '../engine/types'
import { StrokeRecorder, type RawPoint } from './StrokeRecorder'

/** 実機で書いて見つかった、書き味の不具合を再現する */

const ink = { density: 1, load: 1, dryness: 0, bleed: 0 }
const brush: BrushParams = { size: 22, angle: (210 * Math.PI) / 180 }
const RADIUS = 11
/** スマホで半紙全体を表示したときの大きさ */
const PX_PER_MM = 1.3

function record(points: readonly Partial<RawPoint>[], hasPressure: boolean) {
  const recorder = new StrokeRecorder({ brush, hasPressure, toPaper: ({ x, y }) => ({ x: x / PX_PER_MM, y: y / PX_PER_MM }) })
  for (const point of points) recorder.add({ x: 0, y: 0, t: 0, pressure: 0.5, tilt: null, ...point })
  const last = points.at(-1)!
  recorder.end(last.t! + 6)
  return { samples: recorder.samples, overrun: recorder.samples.at(-1)!.x - last.x! / PX_PER_MM }
}

/** 速さ(CSS px/秒)の移り変わりから、右へ進む線を作る */
function lineWithSpeeds(speeds: readonly (readonly [until: number, speed: number])[], hz = 60) {
  const points: { x: number; t: number }[] = []
  let x = 0
  const end = speeds.at(-1)![0]
  for (let t = 0; t <= end; t += 1000 / hz) {
    points.push({ x, t })
    const i = Math.max(0, speeds.findIndex(([until]) => t < until))
    const [until, speed] = speeds[i]!
    const [from, before] = speeds[i - 1] ?? [0, speed]
    x += (before + ((speed - before) * (t - from)) / (until - from)) / hz
  }
  return points
}

describe('指の収筆', () => {
  it.each([60, 120])('急いで書いても、最後に緩めれば、とめになる(%iHz)', (hz) => {
    const { samples, overrun } = record(lineWithSpeeds([[40, 700], [180, 900], [250, 260]], hz), false)
    expect(overrun).toBeLessThan(0.15 * RADIUS)
    expect(samples.at(-1)!.pressure).toBeGreaterThan(0.2)
  })

  it.each([60, 120])('はらいは先が細くなり、指より長くは延びすぎない(%iHz)', (hz) => {
    const { samples, overrun } = record(lineWithSpeeds([[200, 400], [320, 1400]], hz), false)
    expect(overrun).toBeGreaterThan(0.2 * RADIUS)
    expect(overrun).toBeLessThan(1.6 * RADIUS)
    expect(samples.at(-1)!.pressure).toBeLessThan(0.02)
  })

  it('ゆっくり書いて離せば、延びない', () => {
    expect(record(lineWithSpeeds([[600, 200]]), false).overrun).toBeLessThan(0.05 * RADIUS)
  })
})

describe('ペンの震え', () => {
  it('ゆっくり引く線の太さが、震えで玉のように膨らまない', () => {
    const points = Array.from({ length: 240 }, (_, i) => {
      const t = (i * 1000) / 120
      const tremor = (hz: number) => Math.sin((2 * Math.PI * hz * t) / 1000)
      return { x: 0.06 * t + 1.2 * tremor(9), y: 1.2 * tremor(11), t, pressure: 0.45 + 0.12 * tremor(10) }
    })
    const radii = dabsOf({ brush, ink, samples: record(points, true).samples }).filter(({ x }) => x > 20 && x < 85).map((dab) => dab.radius)
    expect(Math.max(...radii) / Math.min(...radii)).toBeLessThan(1.15)
  })
})
