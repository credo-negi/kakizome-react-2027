import { describe, expect, it } from 'vitest'
import { calibrate } from '../input/calibration'
import { gammaOf, SENSITIVITY } from '../input/StrokeRecorder'
import { DEFAULT_SETTINGS, parseSettings } from './settingsSchema'

describe('parseSettings', () => {
  it('保存した設定を、そのまま読み戻す', () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      brushKind: 'small' as const,
      brushSizes: { large: 40, medium: 10, small: 3 },
      calibration: { pen: { low: 0.1, high: 0.7 }, touch: 'none' as const },
      underlay: { kind: 'grid' as const, columns: 3, rows: 5, rules: 4 },
    }
    expect(parseSettings(JSON.parse(JSON.stringify(settings)))).toEqual(settings)
  })

  it.each([null, undefined, 42, 'x', [], {}])('%s からは、既定の設定を作る', (value) => {
    expect(parseSettings(value)).toEqual(DEFAULT_SETTINGS)
  })

  it('壊れた項目だけを既定値に戻し、正しい項目は残す', () => {
    const parsed = parseSettings({
      brushKind: '特大',
      brushSizes: { large: -5, medium: 1e9, small: 4 },
      brushAngle: Number.NaN,
      ink: { density: '濃い', dryness: 0.7 },
      calibration: { pen: { low: 0.8, high: 0.2 }, touch: 3 },
      underlay: { kind: 'rules', columns: 2.5 },
    })
    expect(parsed.brushKind).toBe(DEFAULT_SETTINGS.brushKind)
    expect(parsed.brushSizes).toEqual({ ...DEFAULT_SETTINGS.brushSizes, small: 4 })
    expect(parsed.brushAngle).toBe(DEFAULT_SETTINGS.brushAngle)
    expect(parsed.ink).toEqual({ ...DEFAULT_SETTINGS.ink, dryness: 0.7 })
    expect(parsed.calibration).toEqual({ pen: null, touch: null })
    expect(parsed.underlay).toEqual({ ...DEFAULT_SETTINGS.underlay, kind: 'rules' })
  })
})

describe('calibrate', () => {
  it('弱い線は細く、強い線はほぼいちばん太くなる範囲を決める', () => {
    const range = calibrate([0.12, 0.1, 0.3], [0.5, 0.55, 0.2])
    if (range === 'none') throw new Error('範囲が決まるはず')
    const at = (pressure: number) => (pressure - range.low) / (range.high - range.low)
    expect(at(0.12)).toBeGreaterThan(0.1)
    expect(at(0.12)).toBeLessThan(0.35)
    expect(at(0.5)).toBeGreaterThan(0.9)
  })

  it('差がほとんど無い、または逆なら、測れないとみなす', () => {
    expect(calibrate([0.5, 0.5, 0.5], [0.5, 0.5, 0.5])).toBe('none')
    expect(calibrate([0.6, 0.6, 0.6], [0.3, 0.3, 0.3])).toBe('none')
  })
})

it('感度の標準は、これまでの書き味と同じになる', () => {
  expect(gammaOf(50)).toBe(SENSITIVITY.gamma)
  expect(gammaOf(100)).toBeLessThan(gammaOf(0))
})
