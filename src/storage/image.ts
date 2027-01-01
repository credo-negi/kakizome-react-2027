import type { Size } from '../engine/types'

/** 1 度に描く行の数。大きな紙でも、途中の置き場所を小さく保つ */
const ROWS = 512

/**
 * 上から順に描いた行をつないで PNG にする。size は画素。
 *
 * renderRows が null を返すか、メモリが足りないときは例外になる。
 */
export async function encodePng(
  { width, height }: Size,
  renderRows: (top: number, rows: number) => ImageData | null,
  signal: AbortSignal,
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  try {
    const context = canvas.getContext('2d')
    if (!context) throw new Error('画像を作る場所を確保できません')
    for (let top = 0; top < height; top += ROWS) {
      // 長く止めず、画面の操作に応じられるようにする
      await new Promise((resolve) => setTimeout(resolve))
      signal.throwIfAborted()
      const rows = renderRows(top, Math.min(ROWS, height - top))
      if (!rows) throw new Error('紙を描けません')
      context.putImageData(rows, 0, top)
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    signal.throwIfAborted()
    if (!blob) throw new Error('PNG に変換できません')
    return blob
  } finally {
    // Safari は、使い終えた canvas のメモリをすぐには手放さない
    canvas.width = 0
    canvas.height = 0
  }
}

/** kakizome-20270101-0930.png */
export function imageFileName(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  const date = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`
  return `kakizome-${date}-${two(now.getHours())}${two(now.getMinutes())}.png`
}
