import type { Stroke } from '../engine/types'
import type { Paper } from '../paper/paper'
import { parseArtwork } from './artworkSchema'
import { booleanOf, numberOf, objectOf, oneOf } from './parse'

export const FONT_STYLES = ['brush', 'gyosho', 'kaisho', 'kyokasho'] as const
export type FontStyle = (typeof FONT_STYLES)[number]

/** お手本の元。画像はこの端末の中だけに置き、作品のデータには入れない */
export type TehonSource =
  | { kind: 'strokes'; id: string; strokes: readonly Stroke[]; paper: Paper }
  | { kind: 'text'; text: string; style: FontStyle }
  /** Blob のままだと、Safari のプライベートブラウズで保存できない */
  | { kind: 'image'; bytes: ArrayBuffer; type: string }

export const SPEEDS = ['slow', 'normal', 'fast'] as const

/** お手本の見せ方 */
export type TehonView = {
  isShown: boolean
  /** 0..1 */
  opacity: number
  /** 紙に収まる大きさを 1 とする */
  size: number
  /** 中央からのずれ。紙の幅と高さを 1 とする */
  dx: number
  dy: number
  /** 文字の間隔。自動で決めた間隔に足す量で、字の一辺を 1 とする */
  gapX: number
  gapY: number
  speed: (typeof SPEEDS)[number]
}

export const DEFAULT_TEHON_VIEW: TehonView = { isShown: true, opacity: 0.35, size: 1, dx: 0, dy: 0, gapX: 0, gapY: 0, speed: 'normal' }

/** お手本帳の 1 枚 */
export type SavedTehon = { id: string; savedAt: number; engineVersion: number; paper: Paper; strokes: readonly Stroke[] }

export const MAX_TEXT = 60

export function parseTehonView(value: unknown): TehonView {
  const saved = objectOf(value)
  const d = DEFAULT_TEHON_VIEW
  return {
    isShown: booleanOf(saved.isShown, d.isShown),
    opacity: numberOf(saved.opacity, 0.05, 1, d.opacity),
    size: numberOf(saved.size, 0.2, 3, d.size),
    dx: numberOf(saved.dx, -1, 1, d.dx),
    dy: numberOf(saved.dy, -1, 1, d.dy),
    gapX: numberOf(saved.gapX, -0.3, 1, d.gapX),
    gapY: numberOf(saved.gapY, -0.3, 1, d.gapY),
    speed: oneOf(saved.speed, SPEEDS, d.speed),
  }
}

export function parseTehonSource(value: unknown): TehonSource | null {
  const saved = objectOf(value)
  if (saved.kind === 'image') {
    return saved.bytes instanceof ArrayBuffer ? { kind: 'image', bytes: saved.bytes, type: String(saved.type) } : null
  }
  if (saved.kind === 'text') {
    if (typeof saved.text !== 'string' || saved.text.trim() === '') return null
    return { kind: 'text', text: saved.text.slice(0, MAX_TEXT), style: oneOf(saved.style, FONT_STYLES, 'brush') }
  }
  const { strokes, paper } = parseArtwork(saved)
  return saved.kind === 'strokes' && strokes.length > 0 ? { kind: 'strokes', id: String(saved.id), strokes, paper } : null
}

export function parseSavedTehon(value: unknown): SavedTehon | null {
  const { id, savedAt } = objectOf(value)
  const { engineVersion, paper, strokes } = parseArtwork(value)
  if (typeof id !== 'string' || strokes.length === 0) return null
  return { id, savedAt: numberOf(savedAt, 0, Number.MAX_SAFE_INTEGER, 0), engineVersion, paper, strokes }
}
