import type { Dab, PaperTextureId, View } from '../types'
import { createProgram, type Program } from './gl'
import { PAPER_TEXTURES } from './paperTextures'
import { DAB_FRAGMENT, DAB_VERTEX } from './shaders'

const FLOATS_PER_DAB = 11
/** 頂点の属性の要素数。DAB_VERTEX の location の順 */
const ATTRIBUTES = [3, 3, 3, 2]

export type DabDestination = {
  view: View
  viewport: { width: number; height: number }
  mmPerPx: number
  isScreen: boolean
}

/** 1 画の間は変わらない、筆と紙の性質 */
export type DabSurface = {
  strokeSeed: number
  brushSize: number
  paper: { texture: PaperTextureId; seed: number }
}

/** しずく形を、今の描き込み先へまとめて描く。重なりは濃い方を残す */
export class DabPainter {
  readonly #gl: WebGL2RenderingContext
  readonly #program: Program
  readonly #buffer: WebGLBuffer
  readonly #layout: WebGLVertexArrayObject

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl
    this.#program = createProgram(gl, DAB_VERTEX, DAB_FRAGMENT)
    this.#buffer = gl.createBuffer()
    this.#layout = gl.createVertexArray()
    gl.bindVertexArray(this.#layout)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer)
    let offset = 0
    ATTRIBUTES.forEach((count, location) => {
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, count, gl.FLOAT, false, FLOATS_PER_DAB * 4, offset * 4)
      gl.vertexAttribDivisor(location, 1)
      offset += count
    })
    gl.bindVertexArray(null)
  }

  paint(dabs: readonly Dab[], surface: DabSurface, { view, viewport, mmPerPx, isScreen }: DabDestination): void {
    if (dabs.length === 0) return
    const gl = this.#gl
    const data = new Float32Array(dabs.length * FLOATS_PER_DAB)
    dabs.forEach((dab, i) => {
      data.set(
        [
          dab.x, dab.y, dab.radius, dab.tipX, dab.tipY, dab.tipRadius,
          dab.headingX, dab.headingY, dab.distance, dab.dryness, dab.wetness,
        ],
        i * FLOATS_PER_DAB,
      )
    })
    this.#program.use()
    gl.uniform3f(this.#program.uniform('u_view'), view.scale, view.x, view.y)
    gl.uniform2f(this.#program.uniform('u_viewport'), viewport.width, viewport.height)
    gl.uniform1f(this.#program.uniform('u_upward'), isScreen ? -1 : 1)
    gl.uniform1f(this.#program.uniform('u_mmPerPx'), mmPerPx)
    const { tooth, longFibre } = PAPER_TEXTURES[surface.paper.texture]
    gl.uniform1ui(this.#program.uniform('u_seed'), surface.paper.seed)
    gl.uniform1ui(this.#program.uniform('u_strokeSeed'), surface.strokeSeed)
    gl.uniform1f(this.#program.uniform('u_radius'), surface.brushSize / 2)
    gl.uniform1f(this.#program.uniform('u_tooth'), tooth)
    gl.uniform1f(this.#program.uniform('u_longFibre'), longFibre)
    gl.bindVertexArray(this.#layout)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.MAX)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, dabs.length)
    gl.blendEquation(gl.FUNC_ADD)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
  }

  dispose(): void {
    this.#program.dispose()
    this.#gl.deleteBuffer(this.#buffer)
    this.#gl.deleteVertexArray(this.#layout)
  }
}
