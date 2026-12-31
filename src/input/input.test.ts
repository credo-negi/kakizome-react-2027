import { describe, expect, it } from 'vitest'
import { dabsOf } from '../engine/brush/BrushTip'
import { HANDS, playHand, type Hand } from '../engine/fixtures/hands'
import { PressureDetector, tiltOf } from './pressure'
import { StrokeRecorder } from './StrokeRecorder'

const ink = { density: 1, load: 1, dryness: 0, bleed: 0 }
const brush = { size: 20, angle: (225 * Math.PI) / 180 }
/** スマホで半紙全体を表示したときの大きさ */
const PX_PER_MM = 1.3

/** 筆圧の取れない指で、手の動きをなぞる */
function writeWithFinger(hand: Hand, hz = 60) {
  const recorder = new StrokeRecorder({
    brush,
    hasPressure: false,
    toPaper: ({ x, y }) => ({ x: x / PX_PER_MM, y: y / PX_PER_MM }),
  })
  const points = playHand(hand, hz)
  for (const { x, y, t } of points) recorder.add({ x: x * PX_PER_MM, y: y * PX_PER_MM, t: t + 1000, pressure: 0.5, tilt: null })
  recorder.end(points.at(-1)!.t + 1004)
  return recorder.samples
}

describe('StrokeRecorder', () => {
  it('筆圧の無い指でも、横画は終わりが太い(とめ)', () => {
    const dabs = dabsOf({ brush, ink, samples: writeWithFinger(HANDS.横画) })
    const middle = dabs[Math.floor(dabs.length / 2)]!
    expect(dabs.at(-1)!.radius).toBeGreaterThan(middle.radius * 1.04)
  })

  it.each(['左はらい', 'はね', '右はらい'] as const)('筆圧の無い指でも、%s は先が細くなって終わる', (name) => {
    const dabs = dabsOf({ brush, ink, samples: writeWithFinger(HANDS[name]) })
    const widest = Math.max(...dabs.map((dab) => dab.radius))
    expect(dabs.at(-1)!.radius).toBeLessThan(widest * 0.1)
  })

  it('止めている間に太くなり、上限を超えない', () => {
    const recorder = new StrokeRecorder({ brush, hasPressure: false, toPaper: (point) => point })
    recorder.add({ x: 0, y: 0, t: 0, pressure: 0.5, tilt: null })
    const pressures = Array.from({ length: 60 }, (_, i) => recorder.dwell((i + 1) * 16)?.pressure).filter((p) => p !== undefined)
    expect(pressures.at(-1)).toBeGreaterThan(0.6)
    expect(Math.max(...pressures)).toBeLessThanOrEqual(0.8)
  })

  it('急に速く動かしても、線がペンから大きく遅れない', () => {
    const recorder = new StrokeRecorder({ brush, hasPressure: true, toPaper: (point) => point })
    let x = 0
    let lag = 0
    for (let i = 0; i < 60; i++) {
      // 0.4 秒ゆっくり動かしてから、1 秒に 1200px の速さではらう
      x += (i < 48 ? 100 : 1200) / 120
      const sample = recorder.add({ x, y: 0, t: (i * 1000) / 120, pressure: 0.5, tilt: null })
      lag = Math.max(lag, x - sample.x)
    }
    expect(lag).toBeLessThan(6)
  })

  it('時刻が戻った点が届いても、壊れない', () => {
    const recorder = new StrokeRecorder({ brush, hasPressure: false, toPaper: (point) => point })
    const raw = { pressure: 0.5, tilt: null }
    recorder.add({ x: 0, y: 0, t: 100, ...raw })
    recorder.dwell(180)
    recorder.add({ x: 5, y: 5, t: 150, ...raw })
    recorder.add({ x: 9, y: 9, t: 150, ...raw })
    recorder.end(150)
    const times = recorder.samples.map((sample) => sample.t)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(recorder.samples.flatMap(Object.values).every(Number.isFinite)).toBe(true)
  })

  it('ペンの筆圧と傾きを、そのまま線に反映する', () => {
    const recorder = new StrokeRecorder({ brush, hasPressure: true, toPaper: (point) => point })
    const tilt = { azimuth: 1, altitude: 0.7 }
    const light = recorder.add({ x: 0, y: 0, t: 0, pressure: 0.1, tilt })
    let firm = light
    for (let i = 1; i <= 40; i++) firm = recorder.add({ x: i, y: 0, t: i * 8, pressure: 0.8, tilt })
    expect(light.pressure).toBeLessThan(0.2)
    expect(firm.pressure).toBeGreaterThan(0.8)
    expect(firm.altitude).toBe(tilt.altitude)
    // 設定した向きと、測った傾きの間になる
    expect(firm.azimuth).toBeGreaterThan(Math.PI / 4)
    expect(firm.azimuth).toBeLessThan(tilt.azimuth)
  })
})

describe('PressureDetector', () => {
  const varied = Array.from({ length: 20 }, (_, i) => 0.1 + i * 0.03)

  it('ペンは筆圧ありから始め、値が変わらなければ補完に切り替える', () => {
    const detector = new PressureDetector()
    expect(detector.hasPressure('pen')).toBe(true)
    detector.learn('pen', Array(20).fill(0.5))
    expect(detector.hasPressure('pen')).toBe(false)
    detector.learn('pen', varied)
    expect(detector.hasPressure('pen')).toBe(true)
  })

  it('指は補完から始め、はっきり変わる端末だけ信じる', () => {
    const detector = new PressureDetector()
    expect(detector.hasPressure('touch')).toBe(false)
    detector.learn('touch', varied.map((p) => 0.5 + p * 0.05))
    expect(detector.hasPressure('touch')).toBe(false)
    detector.learn('touch', varied)
    expect(detector.hasPressure('touch')).toBe(true)
  })
})

describe('tiltOf', () => {
  it('角度の API が無くても、tilt から同じ向きを求める', () => {
    const tilt = tiltOf({ pointerType: 'pen', tiltX: 30, tiltY: -20 })!
    expect((tilt.altitude * 180) / Math.PI).toBeCloseTo(55.7, 0)
    expect((tilt.azimuth * 180) / Math.PI).toBeCloseTo(-32.2, 0)
  })

  it('指やマウス、傾きの無いペンでは null', () => {
    expect(tiltOf({ pointerType: 'touch', altitudeAngle: 1, azimuthAngle: 1, tiltX: 0, tiltY: 0 })).toBeNull()
    expect(tiltOf({ pointerType: 'pen', tiltX: 0, tiltY: 0 })).toBeNull()
  })
})
