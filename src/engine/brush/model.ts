/** 筆の性質。長さは筆の半径 R に対する比。値の意味は docs/brush-engine.md の 3 */
export type BrushModel = {
  /** 腹の半径 = R × 筆圧 ^ swell */
  swell: number
  /** 穂先の長さ = R × tipLength × 筆圧 */
  tipLength: number
  /** 穂先の丸み。腹の半径に対する比 */
  tipRoundness: number
  /** 穂先の向きが変わるまでに動く距離 */
  follow: number
  /** 軸の傾きが穂先の向きに与える強さ */
  lean: number
  /** いちばん強いはらいで、離した所から延ばす長さ */
  releaseLength: number
  /** いちばん強いはらいで、離す前からさかのぼって細くする長さ */
  taperLength: number
}

export const BRUSH_MODEL: Readonly<BrushModel> = {
  swell: 0.8,
  tipLength: 1.6,
  tipRoundness: 0.12,
  follow: 0.8,
  lean: 0.9,
  releaseLength: 1.2,
  taperLength: 2.2,
}
