import type { PaperTextureId } from '../types'

/** シェーダーに渡す、和紙ごとの性質。画像素材は使わず、すべて計算で描く */
export type PaperTextureParams = {
  /** 紙の地色(sRGB、0..1) */
  tint: readonly [number, number, number]
  /** 地合いのむら。大きな濃淡 */
  cloud: number
  /** 表面の細かなざらつき */
  grain: number
  /** 短く細い繊維 */
  fibre: number
  /** 雲龍紙のような長い繊維 */
  longFibre: number
  /** 墨の吸い込みやすさ。にじみとかすれに使う(Phase 4) */
  absorbency: number
}

export const PAPER_TEXTURES: Record<PaperTextureId, PaperTextureParams> = {
  plain: { tint: [0.992, 0.988, 0.976], cloud: 0, grain: 0, fibre: 0, longFibre: 0, absorbency: 0.4 },
  hanshi: { tint: [0.988, 0.98, 0.953], cloud: 0.02, grain: 0.035, fibre: 0.05, longFibre: 0, absorbency: 0.5 },
  gasen: { tint: [0.984, 0.973, 0.941], cloud: 0.06, grain: 0.05, fibre: 0.04, longFibre: 0, absorbency: 0.8 },
  torinoko: { tint: [0.965, 0.929, 0.839], cloud: 0.015, grain: 0.012, fibre: 0, longFibre: 0, absorbency: 0.2 },
  unryu: { tint: [0.984, 0.969, 0.925], cloud: 0.03, grain: 0.03, fibre: 0.04, longFibre: 0.16, absorbency: 0.55 },
}
