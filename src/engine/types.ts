/** 長さの単位は、断りのない限り mm。原点は紙の左上 */
export type Size = { width: number; height: number }

/** 紙から画面への変換。scale は 1mm あたりの CSS ピクセル、x と y は紙の左上の画面上の位置 */
export type View = { scale: number; x: number; y: number }

export type PaperTextureId = 'plain' | 'hanshi' | 'gasen' | 'torinoko' | 'unryu'

export type PaperSurface = {
  size: Size
  texture: PaperTextureId
  /** 質感の強さ。0..1 */
  textureStrength: number
  seed: number
}

/** 紙の上の線分。縦か横に限る */
export type GuideLine = { x1: number; y1: number; x2: number; y2: number }

/** 筆の軌跡の 1 点。筆圧の補完と感度の調整は済んでいる */
export type Sample = {
  x: number
  y: number
  /** ストローク開始からの経過時間(ミリ秒) */
  t: number
  /** 0..1 */
  pressure: number
  /** 筆の軸が倒れている方位。+x が 0、+y(下)が π/2 */
  azimuth: number
  /** 筆の軸の立ち具合。垂直が π/2 */
  altitude: number
}

export type BrushParams = {
  /** いちばん強く押したときの太さ(mm) */
  size: number
  /** 起筆で穂先が向く方位。画面の左が 180°、左上が 225°(ラジアンで持つ) */
  angle: number
}

export type InkParams = {
  /** 墨の濃さ。0..1 */
  density: number
  /** 書き始めの墨の残量。0..1 */
  load: number
  /** かすれやすさ。0..1 */
  dryness: number
  /** にじみの強さ。0..1 */
  bleed: number
}

export type Stroke = {
  id: string
  /** 本文と、小筆で書く名前(PLAN の拡張 B) */
  layer: 'main' | 'name'
  seed: number
  /** 書いた時点の設定の写し。後から設定を変えても、書いた線は変わらない */
  brush: BrushParams
  ink: InkParams
  samples: readonly Sample[]
}

/** 印の字の形の細かさ。縦横の画素数 */
export const SEAL_MASK = 160

/** 落款の印。色は朱に決まっている */
export type Seal = {
  id: string
  /** 中心 */
  x: number
  y: number
  /** 一辺、または直径 */
  size: number
  /** 右回り(ラジアン) */
  angle: number
  shape: 'square' | 'round'
  /** 白文は字が白く、朱文は字が朱い */
  style: 'white' | 'red'
  /** 欠けとかすれの乱数種 */
  seed: number
  text: string
  /**
   * 押した時点の字の形。上の行から順に、字の所が 255。
   * 書体は端末によって違うため、後から text で描き直さない
   */
  mask: Uint8Array<ArrayBuffer>
}

/** 筆が紙に触れている、ある瞬間の形。腹の円と穂先の円を包む、しずく形 */
export type Dab = {
  x: number
  y: number
  radius: number
  tipX: number
  tipY: number
  tipRadius: number
  /** 筆の進む向き。毛の筋がこの向きに揃う */
  headingX: number
  headingY: number
  /** 書き始めからの距離 */
  distance: number
  /** 0 で一様に付き、1 に近いほどかすれる */
  dryness: number
  /** にじみの元になる水気。0..1 */
  wetness: number
}
