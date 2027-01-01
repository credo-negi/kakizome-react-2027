import type { InkParams, Seal } from '../engine/types'
import { FULL_CIRCLE, type PressureRange } from '../input/pressure'
import { MAX_COLUMNS, type Underlay } from '../paper/underlay'
import { booleanOf, integerOf, numberOf, objectOf, oneOf, type Unknown } from '../storage/parse'

export type ColorSchemeSetting = 'system' | 'light' | 'dark'
export type BrushKind = 'large' | 'medium' | 'small'

/** 調整ガイドの結果。none は筆圧が取れないこと、null はまだ調べていないことを表す */
export type Calibration = PressureRange | 'none' | null

export type Settings = {
  brushKind: BrushKind
  /** 筆ごとの太さ(mm) */
  brushSizes: Record<BrushKind, number>
  /** 穂先の向き(ラジアン)。傾きが取れないときの向きでもある */
  brushAngle: number
  useTilt: boolean
  /** 0..100。大きいほど、軽い力で太くなる */
  pressureSensitivity: number
  calibration: Record<'pen' | 'touch', Calibration>
  /** 墨の残量は書くたびに変わるので、state/artwork.ts にある */
  ink: Omit<InkParams, 'load'>
  /** 名前用の小筆。大筆とは別に覚える */
  name: { size: number; angle: number; ink: Omit<InkParams, 'load'> }
  /** 次に作る印 */
  seal: Pick<Seal, 'text' | 'shape' | 'style'>
  /** 墨を自分で付ける。切のときは、1 画ごとに少しずつ戻る */
  manualInk: boolean
  /** 指で書くとき、筆先を指の少し上に出す */
  fingerOffset: boolean
  /** ペンを使っていても、指で書けるようにする */
  fingerWithPen: boolean
  colorScheme: ColorSchemeSetting
  underlay: Underlay
}

export const BRUSH_SIZE = { min: 2, max: 100 } as const

export const NAME_BRUSH_SIZE = { min: 1, max: 30 } as const
export const MAX_SEAL_TEXT = 6

export const DEFAULT_SETTINGS: Settings = {
  brushKind: 'large',
  brushSizes: { large: 22, medium: 12, small: 5 },
  brushAngle: (207 * Math.PI) / 180,
  useTilt: true,
  pressureSensitivity: 50,
  calibration: { pen: null, touch: null },
  ink: { density: 1, dryness: 0.35, bleed: 0.2 },
  name: { size: 6, angle: (207 * Math.PI) / 180, ink: { density: 1, dryness: 0.2, bleed: 0.1 } },
  seal: { text: '', shape: 'square', style: 'white' },
  manualInk: false,
  fingerOffset: false,
  fingerWithPen: false,
  colorScheme: 'system',
  underlay: { kind: 'none', columns: 2, rows: 3, rules: 5 },
}

function calibrationOf(value: unknown): Calibration {
  if (value === 'none') return 'none'
  const { low, high } = objectOf(value)
  return typeof low === 'number' && typeof high === 'number' && low >= 0 && high <= 1 && high - low >= 0.05
    ? { low, high }
    : null
}

function inkOf(value: unknown, d: Settings['ink']): Settings['ink'] {
  const ink = objectOf(value)
  return {
    density: numberOf(ink.density, 0.1, 1, d.density),
    dryness: numberOf(ink.dryness, 0, 1, d.dryness),
    bleed: numberOf(ink.bleed, 0, 1, d.bleed),
  }
}

/** 保存されていた値を、使える設定にする。欠けた項目や壊れた項目だけが既定値になる */
export function parseSettings(value: unknown): Settings {
  const saved = objectOf(value)
  const [sizes, underlay, calibration, name, seal] = [
    saved.brushSizes, saved.underlay, saved.calibration, saved.name, saved.seal,
  ].map(objectOf) as [Unknown, Unknown, Unknown, Unknown, Unknown]
  const d = DEFAULT_SETTINGS
  const size = (kind: BrushKind) => numberOf(sizes[kind], BRUSH_SIZE.min, BRUSH_SIZE.max, d.brushSizes[kind])
  return {
    brushKind: oneOf(saved.brushKind, ['large', 'medium', 'small'], d.brushKind),
    brushSizes: { large: size('large'), medium: size('medium'), small: size('small') },
    brushAngle: numberOf(saved.brushAngle, 0, FULL_CIRCLE, d.brushAngle),
    useTilt: booleanOf(saved.useTilt, d.useTilt),
    pressureSensitivity: numberOf(saved.pressureSensitivity, 0, 100, d.pressureSensitivity),
    calibration: { pen: calibrationOf(calibration.pen), touch: calibrationOf(calibration.touch) },
    ink: inkOf(saved.ink, d.ink),
    name: {
      size: numberOf(name.size, NAME_BRUSH_SIZE.min, NAME_BRUSH_SIZE.max, d.name.size),
      angle: numberOf(name.angle, 0, FULL_CIRCLE, d.name.angle),
      ink: inkOf(name.ink, d.name.ink),
    },
    seal: {
      text: typeof seal.text === 'string' ? [...seal.text].slice(0, MAX_SEAL_TEXT).join('') : d.seal.text,
      shape: oneOf(seal.shape, ['square', 'round'], d.seal.shape),
      style: oneOf(seal.style, ['white', 'red'], d.seal.style),
    },
    manualInk: booleanOf(saved.manualInk, d.manualInk),
    fingerOffset: booleanOf(saved.fingerOffset, d.fingerOffset),
    fingerWithPen: booleanOf(saved.fingerWithPen, d.fingerWithPen),
    colorScheme: oneOf(saved.colorScheme, ['system', 'light', 'dark'], d.colorScheme),
    underlay: {
      kind: oneOf(underlay.kind, ['none', 'center', 'grid', 'rules'], d.underlay.kind),
      columns: integerOf(underlay.columns, 1, MAX_COLUMNS, d.underlay.columns),
      rows: integerOf(underlay.rows, 1, 60, d.underlay.rows),
      rules: integerOf(underlay.rules, 2, 12, d.underlay.rules),
    },
  }
}
