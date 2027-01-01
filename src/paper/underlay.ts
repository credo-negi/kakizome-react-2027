import type { GuideLine, Size } from '../engine/types'

/** 下敷き。紙の下に透ける罫線で、作品には含めない */
export type Underlay = {
  kind: 'none' | 'center' | 'grid' | 'rules'
  /** マス目の列数 */
  columns: number
  /** マス目の 1 列の字数 */
  rows: number
  /** 縦罫の行数 */
  rules: number
}

export const MAX_COLUMNS = 3

export const marginOf = ({ width, height }: Size) => Math.min(width, height) * 0.05

/** マスが極端に細長くならない字数の範囲と、最も正方形に近い字数 */
export function rowRange(size: Size, columns: number): { min: number; max: number; best: number } {
  const margin = marginOf(size)
  const cell = (size.width - 2 * margin) / columns
  const squares = (size.height - 2 * margin) / cell
  const best = Math.max(1, Math.round(squares))
  return { min: Math.min(best, Math.max(1, Math.ceil(squares / 1.5))), max: Math.max(best, Math.floor(squares * 1.5)), best }
}

/** マス目の列数と字数。マス目でなければ null */
export function gridOf(size: Size, { kind, columns, rows }: Underlay): { columns: number; rows: number } | null {
  if (kind !== 'grid') return null
  const { min, max } = rowRange(size, columns)
  return { columns, rows: Math.min(max, Math.max(min, rows)) }
}

export function guideLines(size: Size, underlay: Underlay): GuideLine[] {
  const margin = marginOf(size)
  const [left, top, right, bottom] = [margin, margin, size.width - margin, size.height - margin]
  const vertical = (x: number): GuideLine => ({ x1: x, y1: top, x2: x, y2: bottom })
  const horizontal = (y: number): GuideLine => ({ x1: left, y1: y, x2: right, y2: y })
  /** from から to までを count 等分する、両端を含む位置 */
  const divide = (from: number, to: number, count: number) =>
    Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count)

  switch (underlay.kind) {
    case 'none':
      return []
    case 'center':
      return [vertical(size.width / 2), horizontal(size.height / 2)]
    case 'grid': {
      const { columns, rows } = gridOf(size, underlay)!
      return [...divide(left, right, columns).map(vertical), ...divide(top, bottom, rows).map(horizontal)]
    }
    case 'rules':
      return [...divide(left, right, underlay.rules).map(vertical), horizontal(top), horizontal(bottom)]
  }
}
