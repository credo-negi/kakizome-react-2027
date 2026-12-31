import { createProgram, createTarget, type Program, type Target } from './gl'
import { BLEED_START_FRAGMENT, BLEED_STEP_FRAGMENT, RECT_VERTEX } from './shaders'

/** 広げる回数。フレーム時間に左右されないよう固定する。再生しても同じ形になる */
const STEPS = 10

/** 墨のテクスチャの上の範囲(画素) */
export type PixelRect = { x: number; y: number; width: number; height: number }

/** 1 画の水気を、紙の繊維に沿って周りへ広げる */
export class Bleed {
  readonly #gl: WebGL2RenderingContext
  readonly #start: Program
  readonly #step: Program
  /** 読む側と書く側を、1 歩ごとに入れ替える */
  #pair: [Target, Target] | null = null

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl
    this.#start = createProgram(gl, RECT_VERTEX, BLEED_START_FRAGMENT)
    this.#step = createProgram(gl, RECT_VERTEX, BLEED_STEP_FRAGMENT)
  }

  /**
   * 結果は、左上から rect の縦横半分の範囲に入る。
   * reach は広がる距離(mm)、mmPerPx は墨のテクスチャの細かさ。
   * 作業場所を確保できなければ null を返す(にじみなしで続ける)。
   */
  run(stroke: Target, rect: PixelRect, reach: number, mmPerPx: number, seed: number): WebGLTexture | null {
    const gl = this.#gl
    const width = Math.max(1, Math.ceil(rect.width / 2))
    const height = Math.max(1, Math.ceil(rect.height / 2))
    const pair = this.#reserve(width, height)
    if (!pair) return null
    let [from, to] = pair

    const draw = (target: Target, source: WebGLTexture, program: Program, setUniforms: () => void) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
      gl.viewport(0, 0, width, height)
      program.use()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, source)
      gl.uniform4f(program.uniform('u_rect'), 0, 0, 1, 1)
      gl.uniform3f(program.uniform('u_view'), 1, 0, 0)
      gl.uniform2f(program.uniform('u_viewport'), 1, 1)
      setUniforms()
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    draw(from, stroke.texture, this.#start, () => gl.uniform2f(this.#start.uniform('u_origin'), rect.x, rect.y))
    for (let i = 0; i < STEPS; i++) {
      draw(to, from.texture, this.#step, () => {
        gl.uniform1ui(this.#step.uniform('u_seed'), seed)
        gl.uniform1f(this.#step.uniform('u_mmPerPx'), mmPerPx * 2)
        gl.uniform2f(this.#step.uniform('u_size'), width, height)
        gl.uniform2f(this.#step.uniform('u_originMm'), rect.x * mmPerPx, rect.y * mmPerPx)
        gl.uniform1f(this.#step.uniform('u_step'), reach / STEPS / (mmPerPx * 2))
        gl.uniform1f(this.#step.uniform('u_cost'), 1 / STEPS)
        // 毎回向きをずらし、八角形に広がるのを防ぐ
        gl.uniform1f(this.#step.uniform('u_turn'), i * 0.31)
      })
      ;[from, to] = [to, from]
    }
    return from.texture
  }

  dispose(): void {
    this.#start.dispose()
    this.#step.dispose()
    this.#pair?.forEach((target) => target.dispose())
    this.#pair = null
  }

  #reserve(width: number, height: number): [Target, Target] | null {
    const current = this.#pair
    if (current && current[0].width >= width && current[0].height >= height) return current
    const size = [Math.max(width, current?.[0].width ?? 256), Math.max(height, current?.[0].height ?? 256)] as const
    this.#pair = null
    current?.forEach((target) => target.dispose())
    const a = createTarget(this.#gl, ...size, 'R8')
    const b = a && createTarget(this.#gl, ...size, 'R8')
    if (a && b) this.#pair = [a, b]
    else a?.dispose()
    return this.#pair
  }
}
