import type { Size } from '../engine/types'
import { gridOf, marginOf, type Underlay } from './underlay'

/** 紙に置く 1 字。x と y は中心、size は字の一辺(mm) */
export type PlacedCharacter = { char: string; x: number; y: number; size: number; isRotated: boolean }

/** 縦書きで横倒しにする字 */
const ROTATED = new Set('ー〜～…‥—―－-（）()「」『』【】［］〈〉《》＝=')
/** 縦書きで右上に寄せる字と、寄せる量(字の大きさに対する割合) */
const CORNER = new Map<string, number>([...'、。，．'].map((char) => [char, 0.6]))
for (const char of 'ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ') CORNER.set(char, 0.1)

/** マスに対する字の大きさ */
const FILL = 0.88

/** 墨の付く範囲。字の中心から測り、字の一辺を 1 とする */
export type InkBox = { left: number; top: number; right: number; bottom: number }

/** 利用者の調整 */
export type Adjustment = {
  /** 自動で決めた間隔に足す量。字の一辺を 1 とする。マス目では使わない */
  gapX: number
  gapY: number
  /** マス目での字の大きさと、ずらす量(紙の幅と高さを 1 とする)。マス目でなければ、並べた後に全体を動かす */
  size: number
  dx: number
  dy: number
}

/** 自動で決める、すき間の範囲。狭い方で字の大きさを決め、紙が余れば広い方まで広げる */
const GAP_X = { min: 0.2, max: 0.6 }
const GAP_Y = { min: 0.12, max: 0.35 }
/** すき間を、字の形にどれだけ合わせるか。1 では「一」の上下が詰まりすぎて見える */
const INK_WEIGHT = 0.7

/** 間隔を決めるための字の範囲。墨の付く範囲と、字の箱の間を取る */
function opticalBox(char: string, measure: (char: string) => InkBox): InkBox {
  if (char.trim() === '') return { left: 0, top: -0.25, right: 0, bottom: 0.25 }
  const ink = measure(char)
  // 右へ 90 度回すと、上が右、左が上になる
  const turned = ROTATED.has(char) ? { left: -ink.bottom, top: ink.left, right: -ink.top, bottom: ink.right } : ink
  const shift = CORNER.get(char) ?? 0
  const low = (value: number) => Math.min(value, value * INK_WEIGHT - 0.5 * (1 - INK_WEIGHT))
  const high = (value: number) => Math.max(value, value * INK_WEIGHT + 0.5 * (1 - INK_WEIGHT))
  return {
    left: low(turned.left + shift),
    top: low(turned.top - shift),
    right: high(turned.right + shift),
    bottom: high(turned.bottom - shift),
  }
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const clamp = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value))

/**
 * 縦書きで、右の列から順に置く。改行で次の列へ移る。
 * 字の形を見て、すき間が揃って見えるように並べる。
 * マス目の下敷きを使っていれば、そのマスに 1 字ずつ入れる。入りきらない字は置かない。
 * 大きさを変えても、字はマスの中心から動かない。
 */
export function placeCharacters(
  text: string,
  size: Size,
  underlay: Underlay,
  measure: (char: string) => InkBox,
  adjustment: Adjustment,
): PlacedCharacter[] {
  const lines = text.split('\n').map((line) => [...line.trim()]).filter((line) => line.length > 0)
  if (lines.length === 0) return []
  const grid = gridOf(size, underlay)
  return grid ? placeInGrid(lines, size, grid, measure, adjustment) : placeFreely(lines, size, measure, adjustment)
}

/** x と y は、寄せる前の中心 */
function place(char: string, x: number, y: number, side: number): PlacedCharacter[] {
  if (char.trim() === '') return []
  const shift = (CORNER.get(char) ?? 0) * side
  return [{ char, x: x + shift, y: y - shift, size: side, isRotated: ROTATED.has(char) }]
}

function placeInGrid(
  lines: string[][],
  size: Size,
  { columns, rows }: { columns: number; rows: number },
  measure: (char: string) => InkBox,
  adjustment: Adjustment,
): PlacedCharacter[] {
  const margin = marginOf(size)
  const pitchX = (size.width - 2 * margin) / columns
  const pitchY = (size.height - 2 * margin) / rows
  const side = Math.min(pitchX, pitchY) * FILL * adjustment.size
  const centerX = size.width * (0.5 + adjustment.dx)
  const centerY = size.height * (0.5 + adjustment.dy)
  // 1 列に入りきらない分は、次の列へ送る
  return lines
    .flatMap((line) => Array.from({ length: Math.ceil(line.length / rows) }, (_, i) => line.slice(i * rows, (i + 1) * rows)))
    .slice(0, columns)
    .flatMap((line, column) =>
      line.flatMap((char, row) => {
        // 字の形の中心をマスの中心に合わせる。句点や小さい字は、寄せた位置のままにする
        const box = CORNER.has(char) ? { left: 0, top: 0, right: 0, bottom: 0 } : opticalBox(char, measure)
        return place(
          char,
          centerX + ((columns - 1) / 2 - column) * pitchX - ((box.left + box.right) / 2) * side,
          centerY + (row - (rows - 1) / 2) * pitchY - ((box.top + box.bottom) / 2) * side,
          side,
        )
      }),
    )
}

function placeFreely(lines: string[][], size: Size, measure: (char: string) => InkBox, { gapX: addX, gapY: addY }: Adjustment): PlacedCharacter[] {
  const margin = marginOf(size)
  const inner = { width: size.width - 2 * margin, height: size.height - 2 * margin }
  const columns = lines.map((line) => {
    const boxes = line.map((char) => opticalBox(char, measure))
    return {
      line,
      boxes,
      left: Math.min(...boxes.map(({ left }) => left)),
      right: Math.max(...boxes.map(({ right }) => right)),
      /** すき間を除いた高さ */
      height: sum(boxes.map(({ top, bottom }) => bottom - top)),
    }
  })
  const width = sum(columns.map(({ left, right }) => right - left))
  const totalWidth = (gap: number) => width + gap * (columns.length - 1)
  const totalHeight = (gap: number) => Math.max(...columns.map(({ line, height }) => height + gap * (line.length - 1)))
  const fit = (gapX: number, gapY: number) =>
    Math.min(Math.min(inner.width, inner.height) * FILL, inner.width / totalWidth(gapX), inner.height / totalHeight(gapY))

  // まず狭いすき間で字を大きく取り、余った分をすき間に回す
  const largest = fit(GAP_X.min, GAP_Y.min)
  const autoX = columns.length > 1 ? clamp((inner.width / largest - width) / (columns.length - 1), GAP_X) : 0
  const autoY = clamp(
    Math.min(...columns.map(({ line, height }) => (line.length > 1 ? (inner.height / largest - height) / (line.length - 1) : Infinity))),
    GAP_Y,
  )
  const gapX = autoX + addX
  const gapY = autoY + addY
  // 広げて紙からはみ出すなら字を小さくする。詰めても大きくはしない
  const side = Math.min(largest, fit(gapX, gapY))

  const blockHeight = totalHeight(gapY)
  const longest = Math.max(...lines.map((line) => line.length))
  let edge = size.width / 2 + (totalWidth(gapX) * side) / 2
  return columns.flatMap(({ line, boxes, left, right, height }) => {
    const x = edge - right * side
    edge -= (right - left + gapX) * side
    // 字数の同じ列は、上下の端を揃える
    const gap = line.length === longest && longest > 1 ? (blockHeight - height) / (longest - 1) : gapY
    let y = size.height / 2 - (blockHeight * side) / 2
    return line.flatMap((char, i) => {
      const { top, bottom } = boxes[i]!
      const center = y - top * side
      y += (bottom - top + gap) * side
      return place(char, x, center, side)
    })
  })
}
