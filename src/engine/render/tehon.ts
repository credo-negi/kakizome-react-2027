import type { Size, Stroke } from '../types'
import type { InkPaper } from './InkLayer'

/** 墨の下に見せるお手本。size はお手本自身の大きさで、紙への置き方は TehonPlace で決める */
export type TehonContent =
  | { kind: 'strokes'; strokes: readonly Stroke[]; size: Size; paper: InkPaper }
  /** isMask なら、不透明な所だけを朱で塗る。そうでなければ写真として重ねる */
  | { kind: 'picture'; source: TexImageSource; size: Size; isMask: boolean }

/** x と y は左上の位置(紙の mm)、scale はお手本の 1 を紙の何 mm にするか */
export type TehonPlace = { x: number; y: number; scale: number; opacity: number }

export type Picture = { texture: WebGLTexture; size: Size; isMask: boolean; dispose: () => void }

export function uploadPicture(
  gl: WebGL2RenderingContext,
  { source, size, isMask }: TehonContent & { kind: 'picture' },
): Picture | null {
  const texture = gl.createTexture()
  const dispose = () => gl.deleteTexture(texture)
  while (gl.getError() !== gl.NO_ERROR && !gl.isContextLost()) {
    // 以前のエラーを、今回の失敗と取り違えないように読み捨てる
  }
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  // 縮小して見せるので、細い線がちらつかないようにする
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  if (gl.getError() === gl.NO_ERROR) return { texture, size, isMask, dispose }
  dispose()
  return null
}
