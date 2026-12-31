/** 墨の減り方と、かすれ・にじみへの効き方。docs/brush-engine.md の 4 */
export const INK_MODEL = {
  /** 含んだ墨で書ける面積。筆の半径の 2 乗に対する比 */
  capacity: 45,
  /** 残りがこれを下回ると、かすれ始める */
  lowAt: 0.45,
  /** 速さによるかすれが始まる所と、最も強くなる所(R/秒) */
  fast: [18, 90],
  /** 1 画ごとに自動で戻る墨の量 */
  reload: 0.5,
} as const

export type InkState = {
  /** 墨の残量。0..1 */
  load: number
  /** ならした速さ(R/秒) */
  speed: number
}

/** 墨の乾き具合。0 で一様、1 に近いほど紙の白が出る */
export function drynessOf({ load, speed }: InkState, pressure: number, amount: number): number {
  const empty = Math.max(0, 1 - load / INK_MODEL.lowAt)
  const [slow, quick] = INK_MODEL.fast
  const hurry = Math.min(1, Math.max(0, (speed - slow) / (quick - slow)))
  const light = 1 - Math.min(1, pressure / 0.5)
  return Math.min(1, amount * (1.5 * empty + 1.1 * hurry + 0.25 * light * (empty + hurry)))
}

/** にじみの元になる水気。乾いた所や、速く通り過ぎた所ではにじまない */
export function wetnessOf({ speed }: InkState, dryness: number): number {
  return (1 - dryness) ** 1.5 * (0.45 + 0.55 * Math.exp(-speed / 12))
}
