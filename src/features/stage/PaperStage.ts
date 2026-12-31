import { Renderer, type Viewport } from '../../engine/render/Renderer'
import type { GuideLine, PaperSurface, View } from '../../engine/types'
import { attachViewGestures } from '../../input/viewGestures'
import {
  clampView, fitView, interpolateView, panView, pinchView, toPaper, zoomView, type Area, type Pinch, type Point,
} from '../../paper/viewport'

const SETTLE_MS = 280
/** 操作が止まってから、紙の質感を細かく描き直すまでの時間 */
const REFINE_MS = 120
const EMPTY_AREA: Area = { left: 0, top: 0, width: 1, height: 1 }

export type PaperStageOptions = {
  /** 全体表示かどうかが変わったとき */
  onFitChange: (isFit: boolean) => void
}

/**
 * 紙の表示と操作。React の外で動き、変化があったフレームだけ描く。
 *
 * element の padding を、ツールバーなどを避けるための余白として使う。
 */
export class PaperStage {
  readonly #element: HTMLElement
  readonly #canvas: HTMLCanvasElement
  readonly #options: PaperStageOptions
  readonly #cleanups: (() => void)[] = []

  #renderer: Renderer
  #surface: PaperSurface | null = null
  #guides: readonly GuideLine[] = []
  #area = EMPTY_AREA
  #viewport: Viewport = { width: 1, height: 1, pixelRatio: 1 }
  #view: View = { scale: 1, x: 0, y: 0 }
  #isFit = true
  #isMoving = false
  #pinch: { view: View; start: Pinch } | null = null
  #settle: { from: View; to: View; startedAt: number } | null = null
  #frame = 0
  #refineTimer = 0

  constructor(element: HTMLElement, canvas: HTMLCanvasElement, options: PaperStageOptions) {
    this.#element = element
    this.#canvas = canvas
    this.#options = options
    this.#renderer = new Renderer(canvas)

    const resize = new ResizeObserver(() => this.#handleResize())
    resize.observe(element)
    const abort = new AbortController()
    canvas.addEventListener('webglcontextlost', (event) => event.preventDefault(), abort)
    canvas.addEventListener('webglcontextrestored', () => this.#restore(), abort)
    this.#cleanups.push(
      () => resize.disconnect(),
      () => abort.abort(),
      attachViewGestures(element, {
        onPinchStart: (start) => {
          this.#settle = null
          this.#pinch = { view: this.#view, start }
        },
        onPinch: (now) => {
          if (this.#pinch && this.#surface) {
            this.#move(pinchView(this.#pinch.view, this.#pinch.start, now, this.#surface.size, this.#area))
          }
        },
        onPinchEnd: () => {
          const pivot = this.#pinch?.start.center
          this.#pinch = null
          if (this.#surface) this.#settleTo(clampView(this.#view, this.#surface.size, this.#area, pivot))
        },
        onPan: (dx, dy) => this.pan(dx, dy),
        onZoom: (factor, pivot) => this.zoom(factor, pivot),
      }),
    )
  }

  setSurface(surface: PaperSurface): void {
    const previous = this.#surface?.size
    this.#surface = surface
    this.#renderer.setSurface(surface)
    if (previous?.width !== surface.size.width || previous.height !== surface.size.height) {
      this.#settle = null
      this.#pinch = null
      this.#setView(fitView(surface.size, this.#area))
    }
    this.#requestFrame()
  }

  setGuides(guides: readonly GuideLine[]): void {
    this.#guides = guides
    this.#renderer.setGuides(guides)
    this.#requestFrame()
  }

  /** 紙全体が見える表示に戻す */
  fit(): void {
    if (this.#surface) this.#settleTo(fitView(this.#surface.size, this.#area))
  }

  pan(dx: number, dy: number): void {
    if (!this.#surface) return
    this.#settle = null
    this.#move(panView(this.#view, dx, dy, this.#surface.size, this.#area))
  }

  zoom(factor: number, pivot?: Point): void {
    if (!this.#surface) return
    this.#settle = null
    const center = { x: this.#area.left + this.#area.width / 2, y: this.#area.top + this.#area.height / 2 }
    this.#move(zoomView(this.#view, factor, pivot ?? center, this.#surface.size, this.#area))
  }

  renderSwatch(surface: Omit<PaperSurface, 'size'>, pixels: number, scale: number): ImageData | null {
    return this.#renderer.renderSwatch(surface, pixels, scale)
  }

  dispose(): void {
    cancelAnimationFrame(this.#frame)
    clearTimeout(this.#refineTimer)
    for (const cleanup of this.#cleanups) cleanup()
    this.#renderer.dispose()
  }

  #restore(): void {
    this.#renderer = new Renderer(this.#canvas)
    if (this.#surface) this.#renderer.setSurface(this.#surface)
    this.#renderer.setGuides(this.#guides)
    this.#requestFrame()
  }

  #handleResize(): void {
    const { clientWidth: width, clientHeight: height } = this.#element
    if (width === 0 || height === 0) return
    const style = getComputedStyle(this.#element)
    const [left, top, right, bottom] = [
      style.paddingLeft, style.paddingTop, style.paddingRight, style.paddingBottom,
    ].map(parseFloat) as [number, number, number, number]
    const previousArea = this.#area
    this.#area = { left, top, width: Math.max(1, width - left - right), height: Math.max(1, height - top - bottom) }
    this.#viewport = { width, height, pixelRatio: Math.min(3, devicePixelRatio) }
    this.#canvas.width = Math.round(width * this.#viewport.pixelRatio)
    this.#canvas.height = Math.round(height * this.#viewport.pixelRatio)

    this.#settle = null
    if (this.#surface) {
      const { size } = this.#surface
      if (this.#isFit) {
        this.#setView(fitView(size, this.#area))
      } else {
        // 画面の中央に見えていた所を、中央に保つ
        const { scale } = this.#view
        const center = toPaper(this.#view, {
          x: previousArea.left + previousArea.width / 2,
          y: previousArea.top + previousArea.height / 2,
        })
        const x = this.#area.left + this.#area.width / 2 - center.x * scale
        const y = this.#area.top + this.#area.height / 2 - center.y * scale
        this.#setView(clampView({ scale, x, y }, size, this.#area))
      }
    }
    // canvas の大きさを変えると中身が消えるため、次のフレームを待たずに描く
    this.#draw()
  }

  /** 操作による移動。しばらく続かなければ細かく描き直す */
  #move(view: View): void {
    this.#isMoving = true
    delete this.#canvas.dataset.paperRect
    clearTimeout(this.#refineTimer)
    this.#refineTimer = window.setTimeout(() => {
      // 描画が遅い端末でも、動きの途中を止まったとみなさない
      if (this.#pinch || this.#settle) return
      this.#isMoving = false
      this.#requestFrame()
    }, REFINE_MS)
    this.#setView(view)
    this.#requestFrame()
  }

  #settleTo(to: View): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.#move(to)
      return
    }
    this.#settle = { from: this.#view, to, startedAt: performance.now() }
    delete this.#canvas.dataset.paperRect
    this.#requestFrame()
  }

  #setView(view: View): void {
    this.#view = view
    if (!this.#surface) return
    const fit = fitView(this.#surface.size, this.#area)
    const isFit = Math.abs(view.scale / fit.scale - 1) < 0.005
    if (isFit !== this.#isFit) {
      this.#isFit = isFit
      this.#options.onFitChange(isFit)
    }
  }

  #requestFrame(): void {
    if (this.#frame) return
    this.#frame = requestAnimationFrame((now) => {
      this.#frame = 0
      this.#advanceSettle(now)
      this.#draw()
    })
  }

  #advanceSettle(now: number): void {
    if (!this.#settle) return
    const { from, to, startedAt } = this.#settle
    const t = Math.min(1, Math.max(0, (now - startedAt) / SETTLE_MS))
    if (t === 1) this.#settle = null
    this.#move(t === 1 ? to : interpolateView(from, to, 1 - (1 - t) ** 3))
  }

  #draw(): void {
    if (!this.#surface) return
    this.#renderer.render(this.#view, this.#viewport, this.#isMoving)
    if (this.#isMoving) return
    // 動きが止まったときだけ付ける、紙の表示位置。テストと不具合の調査に使う
    const { scale, x, y } = this.#view
    const { width, height } = this.#surface.size
    this.#canvas.dataset.paperRect = [x, y, width * scale, height * scale].map((n) => n.toFixed(1)).join(' ')
  }
}
