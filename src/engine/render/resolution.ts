import type { Size } from '../types'

const MAX_PX_PER_MM = 8
const MAX_SIDE = 8192
/** iOS Safari の canvas の上限(約 1678 万画素)に収まる値 */
const MAX_PIXELS = 16_000_000

/** 墨を置くテクスチャの細かさ。大きな紙ほど、メモリに収まるように粗くする */
export function pxPerMm({ width, height }: Size, maxTextureSize: number): number {
  const maxSide = Math.min(MAX_SIDE, maxTextureSize)
  return Math.min(MAX_PX_PER_MM, maxSide / Math.max(width, height), Math.sqrt(MAX_PIXELS / (width * height)))
}

export function textureSize({ width, height }: Size, scale: number): Size {
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) }
}
