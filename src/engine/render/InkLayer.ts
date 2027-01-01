import { dabsOf } from '../brush/BrushTip'
import { BRUSH_MODEL, type BrushModel } from '../brush/model'
import type { Dab, PaperTextureId, Size, Stroke } from '../types'
import type { Bleed, PixelRect } from './Bleed'
import type { DabPainter } from './DabPainter'
import { createTarget, type Program, type Target } from './gl'
import { PAPER_TEXTURES } from './paperTextures'
import { pxPerMm, textureSize } from './resolution'

/** 取り消しを速くするための写しを、何画ごとに、いくつまで持つか */
const SNAPSHOT_EVERY = 5
const SNAPSHOT_LIMIT = 3

/** にじみが最も広がるときの距離(mm) */
const MAX_BLEED = 8

/** 墨の付き方に関わる、紙の性質 */
export type InkPaper = { texture: PaperTextureId; seed: number }

type LiveBrush = Pick<Stroke, 'brush' | 'seed'>

type Bounds = { left: number; top: number; right: number; bottom: number }

/**
 * 紙に置いた墨。ストロークの列を正とし、テクスチャはそこから作る。
 *
 * 書いている途中の 1 画は stroke に描き、書き終えたら sync で軌跡から描き直して確定する。
 * 書いた直後と、取り消しや復元の後が、必ず同じ絵になる。
 */
export class InkLayer {
  readonly size: Size
  readonly ink: Target
  /** 書いている 1 画。R が墨、G がにじみの元になる水気 */
  readonly stroke: Target
  readonly #gl: WebGL2RenderingContext
  readonly #painter: DabPainter
  readonly #commit: Program
  readonly #bleed: Bleed
  #paper: InkPaper
  readonly #scale: number
  #model: BrushModel = BRUSH_MODEL
  #drawn: Stroke[] = []
  #snapshots: { count: number; target: Target }[] = []
  #liveBounds: Bounds | null = null

  constructor(
    gl: WebGL2RenderingContext,
    size: Size,
    paper: InkPaper,
    tools: { painter: DabPainter; commit: Program; bleed: Bleed },
    /** 細かさより軽さを優先するとき(お手本・縮小した見本)の、画素数の上限 */
    maxPixels = Infinity,
  ) {
    this.#gl = gl
    this.size = size
    this.#paper = paper
    this.#painter = tools.painter
    this.#commit = tools.commit
    this.#bleed = tools.bleed
    const targets = allocate(gl, size, maxPixels)
    this.ink = targets.ink
    this.stroke = targets.stroke
    this.#scale = targets.scale
  }

  /** 書いている途中の 1 画に描き足す */
  paintLive(dabs: readonly Dab[], stroke: LiveBrush): void {
    this.#liveBounds = this.#paint(dabs, stroke, this.#liveBounds)
  }

  clearLive(): void {
    if (this.#liveBounds) this.#clear(this.stroke, this.#liveBounds)
    this.#liveBounds = null
  }

  setModel(model: BrushModel): void {
    this.#model = model
    this.#redraw()
  }

  /** 紙が変わると、かすれ方とにじみ方が変わる */
  setPaper(paper: InkPaper): void {
    if (paper.texture === this.#paper.texture && paper.seed === this.#paper.seed) return
    this.#paper = paper
    this.#redraw()
  }

  #redraw(): void {
    const strokes = this.#drawn
    this.#rollBack(0, true)
    this.sync(strokes)
  }

  /** 墨を、渡されたストロークの列と同じ状態にする。違う所から後だけを描き直す */
  sync(strokes: readonly Stroke[]): void {
    this.clearLive()
    let common = 0
    while (common < this.#drawn.length && this.#drawn[common] === strokes[common]) common++
    if (common < this.#drawn.length) this.#rollBack(common)
    for (const stroke of strokes.slice(this.#drawn.length)) {
      this.#draw(stroke)
      this.#drawn.push(stroke)
      const { length } = this.#drawn
      if (length % SNAPSHOT_EVERY === 0 && strokes.length - length < SNAPSHOT_EVERY * SNAPSHOT_LIMIT) this.#takeSnapshot()
    }
  }

  dispose(): void {
    this.ink.dispose()
    this.stroke.dispose()
    for (const { target } of this.#snapshots) target.dispose()
  }

  #draw(stroke: Stroke): void {
    const gl = this.#gl
    const painted = this.#paint(dabsOf(stroke, this.#model), stroke, null)
    if (!painted) return
    const reach = stroke.ink.bleed * PAPER_TEXTURES[this.#paper.texture].absorbency * MAX_BLEED
    const bounds = grow(painted, reach)
    const rect = this.#toPixels(bounds)
    // 紙の外だけの線
    if (!rect) return
    // にじませないときは、余分な計算を一切しない
    const halo = reach > 0.1 ? this.#bleed.run(this.stroke, rect, reach, 1 / this.#scale, this.#paper.seed) : null
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ink.framebuffer)
    gl.viewport(0, 0, this.ink.width, this.ink.height)
    this.#withScissor(bounds, () => {
      this.#commit.use()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.stroke.texture)
      gl.uniform1i(this.#commit.uniform('u_source'), 0)
      gl.uniform1i(this.#commit.uniform('u_halo'), 1)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, halo)
      gl.activeTexture(gl.TEXTURE0)
      gl.uniform4f(this.#commit.uniform('u_haloRect'), rect.x, rect.y, halo ? rect.width : 0, rect.height)
      gl.uniform1f(this.#commit.uniform('u_density'), stroke.ink.density)
      gl.uniform4f(this.#commit.uniform('u_rect'), 0, 0, 1, 1)
      gl.uniform3f(this.#commit.uniform('u_view'), 1, 0, 0)
      gl.uniform2f(this.#commit.uniform('u_viewport'), 1, 1)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.disable(gl.BLEND)
    })
    this.#clear(this.stroke, bounds)
  }

  /** stroke に描き、墨の付いた範囲(画素)を返す */
  #paint(dabs: readonly Dab[], { brush, seed }: LiveBrush, previous: Bounds | null): Bounds | null {
    if (dabs.length === 0) return previous
    const gl = this.#gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.stroke.framebuffer)
    gl.viewport(0, 0, this.stroke.width, this.stroke.height)
    this.#painter.paint(dabs, { strokeSeed: seed, brushSize: brush.size, paper: this.#paper }, {
      view: { scale: 1, x: 0, y: 0 },
      viewport: this.size,
      mmPerPx: 1 / this.#scale,
      isScreen: false,
    })
    const bounds = previous ?? { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    for (const { x, y, radius, tipX, tipY, tipRadius } of dabs) {
      bounds.left = Math.min(bounds.left, x - radius, tipX - tipRadius)
      bounds.top = Math.min(bounds.top, y - radius, tipY - tipRadius)
      bounds.right = Math.max(bounds.right, x + radius, tipX + tipRadius)
      bounds.bottom = Math.max(bounds.bottom, y + radius, tipY + tipRadius)
    }
    return bounds
  }

  #clear(target: Target, bounds?: Bounds): void {
    const gl = this.#gl
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    gl.clearColor(0, 0, 0, 0)
    if (bounds) this.#withScissor(bounds, () => gl.clear(gl.COLOR_BUFFER_BIT))
    else gl.clear(gl.COLOR_BUFFER_BIT)
  }

  /** 紙からはみ出した分を除いた、画素の範囲 */
  #toPixels({ left, top, right, bottom }: Bounds): PixelRect | null {
    const [x, y] = [Math.max(0, Math.floor(left * this.#scale) - 2), Math.max(0, Math.floor(top * this.#scale) - 2)]
    const width = Math.min(this.ink.width, Math.ceil(right * this.#scale) + 2) - x
    const height = Math.min(this.ink.height, Math.ceil(bottom * this.#scale) + 2) - y
    return width > 0 && height > 0 ? { x, y, width, height } : null
  }

  #withScissor(bounds: Bounds, action: () => void): void {
    const gl = this.#gl
    const rect = this.#toPixels(bounds)
    if (!rect) return
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(rect.x, rect.y, rect.width, rect.height)
    action()
    gl.disable(gl.SCISSOR_TEST)
  }

  /** count 画目までの状態に戻す。写しが無ければ、白紙まで戻る */
  #rollBack(count: number, isModelChanged = false): void {
    this.#snapshots = this.#snapshots.filter((snapshot) => {
      if (snapshot.count <= count && !isModelChanged) return true
      snapshot.target.dispose()
      return false
    })
    const snapshot = this.#snapshots.at(-1)
    if (snapshot) this.#copy(snapshot.target, this.ink)
    else this.#clear(this.ink)
    this.#drawn = this.#drawn.slice(0, snapshot?.count ?? 0)
  }

  #takeSnapshot(): void {
    const count = this.#drawn.length
    if (this.#snapshots.some((snapshot) => snapshot.count === count)) return
    // 古い写しの置き場所を使い回す
    const target =
      this.#snapshots.length >= SNAPSHOT_LIMIT
        ? this.#snapshots.shift()!.target
        : createTarget(this.#gl, this.ink.width, this.ink.height, 'R8')
    // メモリが足りなければ写しを諦める。取り消しが遅くなるだけで、動作は変わらない
    if (!target) return
    this.#copy(this.ink, target)
    this.#snapshots.push({ count, target })
  }

  #copy(from: Target, to: Target): void {
    const gl = this.#gl
    const { width, height } = from
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.framebuffer)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.framebuffer)
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
}

function grow({ left, top, right, bottom }: Bounds, margin: number): Bounds {
  return { left: left - margin, top: top - margin, right: right + margin, bottom: bottom + margin }
}

/** メモリが足りない端末では、粗くして確保し直す */
function allocate(gl: WebGL2RenderingContext, size: Size, maxPixels: number): { ink: Target; stroke: Target; scale: number } {
  let scale = Math.min(
    pxPerMm(size, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number),
    Math.sqrt(maxPixels / (size.width * size.height)),
  )
  for (let attempt = 0; attempt < 5; attempt++, scale *= 0.7) {
    const { width, height } = textureSize(size, scale)
    const ink = createTarget(gl, width, height, 'R8')
    const stroke = ink && createTarget(gl, width, height, 'RG8')
    if (ink && stroke) return { ink, stroke, scale }
    ink?.dispose()
  }
  throw new Error('墨を置く領域を確保できません')
}
