import type { Dab, View } from '../types'
import { createProgram, type Program } from './gl'
import { DAB_FRAGMENT, DAB_VERTEX } from './shaders'

const FLOATS_PER_DAB = 6

export type DabDestination = {
  view: View
  viewport: { width: number; height: number }
  mmPerPx: number
  isScreen: boolean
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
    for (const location of [0, 1]) {
      gl.enableVertexAttribArray(location)
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, FLOATS_PER_DAB * 4, location * 12)
      gl.vertexAttribDivisor(location, 1)
    }
    gl.bindVertexArray(null)
  }

  paint(dabs: readonly Dab[], { view, viewport, mmPerPx, isScreen }: DabDestination): void {
    if (dabs.length === 0) return
    const gl = this.#gl
    const data = new Float32Array(dabs.length * FLOATS_PER_DAB)
    dabs.forEach((dab, i) => {
      data.set([dab.x, dab.y, dab.radius, dab.tipX, dab.tipY, dab.tipRadius], i * FLOATS_PER_DAB)
    })
    this.#program.use()
    gl.uniform3f(this.#program.uniform('u_view'), view.scale, view.x, view.y)
    gl.uniform2f(this.#program.uniform('u_viewport'), viewport.width, viewport.height)
    gl.uniform1f(this.#program.uniform('u_upward'), isScreen ? -1 : 1)
    gl.uniform1f(this.#program.uniform('u_mmPerPx'), mmPerPx)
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
