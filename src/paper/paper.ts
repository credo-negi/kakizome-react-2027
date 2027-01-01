import type { PaperTextureId } from '../engine/types'
import type { PaperId } from './sizes'

/** 作品を書く紙。作品と一緒に保存する(docs/brush-engine.md の Artwork.paper) */
export type Paper = {
  id: PaperId
  landscape: boolean
  texture: PaperTextureId
  textureStrength: number
  /** 紙の模様を決める乱数種。同じ値なら同じ紙になる */
  seed: number
}

export const DEFAULT_PAPER: Paper = {
  id: 'hanshi',
  landscape: false,
  texture: 'hanshi',
  textureStrength: 0.6,
  seed: 2027,
}
