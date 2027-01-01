import { SEAL_MASK, type Seal } from '../types'

/** 印の字の形を載せたテクスチャ。動かしている間に作り直さないよう、形ごとに持っておく */
export class SealTextures {
  readonly #gl: WebGL2RenderingContext
  readonly #textures = new Map<Seal['mask'], WebGLTexture>()

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl
  }

  get(mask: Seal['mask']): WebGLTexture {
    const gl = this.#gl
    let texture = this.#textures.get(mask)
    if (!texture) {
      texture = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SEAL_MASK, SEAL_MASK, 0, gl.RED, gl.UNSIGNED_BYTE, mask)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      this.#textures.set(mask, texture)
    }
    return texture
  }

  /** 使わなくなった形を手放す */
  keep(seals: readonly Seal[]): void {
    const used = new Set(seals.map(({ mask }) => mask))
    for (const [mask, texture] of this.#textures) {
      if (used.has(mask)) continue
      this.#gl.deleteTexture(texture)
      this.#textures.delete(mask)
    }
  }
}
