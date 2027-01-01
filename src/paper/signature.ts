import type { Seal, Size } from '../engine/types'
import { marginOf } from './underlay'

export type PaperRect = Size & { x: number; y: number }

/** 印の大きさの範囲(mm) */
export const SEAL_SIZE = { min: 6, max: 90 } as const

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** 名前を書くときに拡大する所。縦書きの名前は、左の端の下寄りに入れる */
export function nameArea({ width, height }: Size): PaperRect {
  const w = Math.min(width, Math.max(width * 0.28, 40))
  const h = Math.min(height, clamp(height * 0.36, w, w * 2))
  return { x: 0, y: height - h, width: w, height: h }
}

/** 印を押す所。名前の下に、2 つ目からはその上に重ならないように置く */
export function sealPlace(size: Size, seals: readonly Pick<Seal, 'y' | 'size'>[]): { x: number; y: number; size: number } {
  const side = clamp(Math.min(size.width, size.height) * 0.08, 10, 60)
  const area = nameArea(size)
  const y = size.height - marginOf(size) - side * 0.6 - seals.length * side * 1.3
  return { x: area.width / 2, y: Math.max(side, y), size: Math.round(side) }
}

/** 印を動かすときに拡大する所 */
export function sealArea(size: Size, { x, y, size: side }: Pick<Seal, 'x' | 'y' | 'size'>): PaperRect {
  const length = Math.min(side * 6, size.width, size.height)
  return { x: clamp(x - length / 2, 0, size.width - length), y: clamp(y - length / 2, 0, size.height - length), width: length, height: length }
}
