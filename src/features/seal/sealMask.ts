import { SEAL_MASK, type Seal } from '../../engine/types'

/** 印の中の 1 字分の場所。印の一辺を 1 とする */
type Cell = { x: number; y: number; width: number; height: number }

/** 縦書きで、右の列から詰める。列ごとの字数 */
const COLUMNS: Record<number, readonly number[]> = { 1: [1], 2: [2], 3: [2, 1], 4: [2, 2], 5: [3, 2], 6: [3, 3] }
/** 字を並べる範囲の一辺。丸印では円の内側に収める */
const INNER = { square: 0.78, round: 0.66 } as const
/** 字と字の間 */
const GAP = 0.035
/** マスに合わせて字を縦長や横長にする限度 */
const MAX_STRETCH = 1.45

export function sealCells(count: number, shape: Seal['shape']): Cell[] {
  const inner = INNER[shape]
  const start = (1 - inner) / 2
  const columns = COLUMNS[count] ?? []
  const width = (inner - GAP * (columns.length - 1)) / columns.length
  return columns.flatMap((rows, column) => {
    const height = (inner - GAP * (rows - 1)) / rows
    return Array.from({ length: rows }, (_, row) => ({
      x: start + (columns.length - 1 - column) * (width + GAP),
      y: start + row * (height + GAP),
      width,
      height,
    }))
  })
}

/** 印の字の形を作る。書体は読み込んでおくこと */
export function makeSealMask(text: string, shape: Seal['shape'], family: string): Seal['mask'] {
  const canvas = Object.assign(document.createElement('canvas'), { width: SEAL_MASK, height: SEAL_MASK })
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  const characters = [...text]
  const cells = sealCells(characters.length, shape)
  context.font = `100px ${family}`
  context.lineJoin = 'round'
  characters.forEach((char, i) => {
    const cell = cells[i]!
    const box = context.measureText(char)
    // 彫った字らしく太らせる分も、字の大きさに入れる
    const thickness = 5
    const width = box.actualBoundingBoxLeft + box.actualBoundingBoxRight + thickness
    const height = box.actualBoundingBoxAscent + box.actualBoundingBoxDescent + thickness
    const [fitX, fitY] = [(cell.width * SEAL_MASK) / width, (cell.height * SEAL_MASK) / height]
    const least = Math.min(fitX, fitY)
    const [scaleX, scaleY] = [Math.min(fitX, least * MAX_STRETCH), Math.min(fitY, least * MAX_STRETCH)]
    context.setTransform(scaleX, 0, 0, scaleY, (cell.x + cell.width / 2) * SEAL_MASK, (cell.y + cell.height / 2) * SEAL_MASK)
    context.lineWidth = thickness
    const x = (box.actualBoundingBoxLeft - box.actualBoundingBoxRight) / 2
    const y = (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2
    context.fillText(char, x, y)
    context.strokeText(char, x, y)
  })
  const { data } = context.getImageData(0, 0, SEAL_MASK, SEAL_MASK)
  return Uint8Array.from({ length: SEAL_MASK ** 2 }, (_, i) => data[i * 4 + 3]!)
}
