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
