import { BrushTip } from '../../engine/brush/BrushTip'
import { BRUSH_MODEL, type BrushModel } from '../../engine/brush/model'
import { Renderer, type ImageOptions, type Overview, type Viewport } from '../../engine/render/Renderer'
import type { TehonContent, TehonPlace } from '../../engine/render/tehon'
import type { BrushParams, Dab, GuideLine, InkParams, PaperSurface, Sample, Seal, Size, Stroke, View } from '../../engine/types'
import { FLICK, type FlickParams } from '../../input/flick'
import { createSeed } from '../../platform'
import { DragInput } from '../../input/dragInput'
import { suppressNativeTouch } from '../../input/nativeTouch'
import { StrokeInput } from '../../input/strokeInput'
import type { PressureRange } from '../../input/pressure'
import { SENSITIVITY, StrokeRecorder, SYNTHESIS, type SynthesisParams } from '../../input/StrokeRecorder'
import { attachViewGestures } from '../../input/viewGestures'
import { encodePng } from '../../storage/image'
import { TehonPlayer } from './TehonPlayer'
import {
  clampView, fitView, focusView, interpolateView, panView, pinchView, toPaper, toScreen, zoomView, type Area, type Pinch, type Point,
} from '../../paper/viewport'

const SETTLE_MS = 280
/** 操作が止まってから、紙の質感を細かく描き直すまでの時間 */
const REFINE_MS = 120
/** 全体図の大きさの上限(CSS px) */
const OVERVIEW_SIZE = { width: 72, height: 96 }
/** 描画の仕組みを失ってから、利用者に知らせるまでの時間。ふつうはすぐに戻る */
const LOST_NOTICE_MS = 2000
/** 指で書くとき、筆先を指よりどれだけ上に出すか(CSS px) */
const FINGER_OFFSET = 44
/** 小さな印も指で選べるように、この大きさまでは外れても選ぶ(CSS px) */
const SEAL_REACH = 24
const EMPTY_AREA: Area = { left: 0, top: 0, width: 1, height: 1 }

/** 書き始めるときに読む、道具の設定 */
export type StageTools = {
  brush: BrushParams
  ink: InkParams
  gamma: number
  calibrationOf: (pointerType: string) => PressureRange | 'none' | null
  useTilt: boolean
  fingerOffset: boolean
  fingerWithPen: boolean
}

export type PaperStageOptions = {
  /** 全体表示かどうかが変わったとき */
  onFitChange: (isFit: boolean) => void
  /** 書き始めと書き終わり。書いている間に React を描き直さないこと */
  onWritingChange: (isWriting: boolean) => void
  /** 紙を描けなくなったまま戻らないとき true、戻ったら false */
  onLostChange: (isLost: boolean) => void
  /** 筆順の再生が進んだ。再生していなければ null */
  onPlaybackChange: (playback: Playback | null) => void
  /** 1 画を書き終えた。samples は書いた軌跡 */
  onStroke: (stroke: Pick<Stroke, 'brush' | 'ink' | 'seed' | 'samples'>) => void
  /** 印が選ばれた */
  onSealSelect: (id: string) => void
  /** 印を動かし終えた */
  onSealMove: (id: string, to: Point) => void
  tools: () => StageTools
}

export type Playback = { isPlaying: boolean; done: number; total: number }

type LiveStroke = Pick<Stroke, 'brush' | 'ink' | 'seed'> & {
  tip: BrushTip
  recorder: StrokeRecorder
  /** 確定したが、まだ描いていない形 */
  pending: Dab[]
  predicted: readonly Sample[]
}

/** 書き味の調整画面に渡す、描いたフレームの情報 */
export type StageFrame = {
  view: View
  /** 書いている線、または最後に書いた線 */
  stroke: Pick<Stroke, 'brush' | 'ink' | 'samples'> | null
  isWriting: boolean
  /** 前のフレームからの時間(ミリ秒) */
  interval: number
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
  readonly #cancelGestures: () => void

  #renderer: Renderer
  #surface: PaperSurface | null = null
  #guides: readonly GuideLine[] = []
  #area = EMPTY_AREA
  #viewport: Viewport = { width: 1, height: 1, pixelRatio: 1 }
  #view: View = { scale: 1, x: 0, y: 0 }
  #isFit = true
  #isMoving = false
  #strokes: readonly Stroke[] = []
  #live: LiveStroke | null = null
  #tehon: TehonContent | null = null
  #tehonPlace: TehonPlace | null = null
  #player: TehonPlayer | null = null
  #playedAt = 0
  #seals: readonly Seal[] = []
  /** 動かしている印。null でなければ、筆は使えない */
  #sealId: string | null = null
  #sealDrag: { from: Point; to: Point } | null = null
  /** 動かしている印を囲む枠 */
  sealFrame: HTMLElement | null = null
  /** focusOn の前の表示 */
  #viewBefore: { view: View; isFit: boolean } | null = null
  #model: BrushModel = BRUSH_MODEL
  /** 書き味の調整画面(?tune)が使う */
  synthesis: SynthesisParams = SYNTHESIS
  flick: FlickParams = FLICK
  observer: ((frame: StageFrame) => void) | null = null
  readonly #input: StrokeInput
  readonly #drag: DragInput
  #pinch: { view: View; start: Pinch } | null = null
  #settle: { from: View; to: View; startedAt: number } | null = null
  #frame = 0
  #drawnAt = 0
  #refineTimer = 0
  #lostTimer = 0

  constructor(element: HTMLElement, canvas: HTMLCanvasElement, options: PaperStageOptions) {
    this.#element = element
    this.#canvas = canvas
    this.#options = options
    this.#renderer = new Renderer(canvas)

    const resize = new ResizeObserver(() => this.#handleResize())
    resize.observe(element)
    const abort = new AbortController()
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      clearTimeout(this.#lostTimer)
      this.#lostTimer = window.setTimeout(() => options.onLostChange(true), LOST_NOTICE_MS)
    }, abort)
    canvas.addEventListener('webglcontextrestored', () => this.#restore(), abort)
    // 2 本目の指が触れたとき、線を譲るかどうかを先に決められるよう、筆の入力を先に登録する
    this.#input = new StrokeInput(element, {
      onStart: (pointerType, hasPressure) => this.#startStroke(pointerType, hasPressure),
      calibrationOf: (pointerType) => options.tools().calibrationOf(pointerType),
      usesTilt: () => options.tools().useTilt,
      onSamples: (samples, predicted) => this.#extendStroke(samples, predicted),
      onFinish: () => this.#finishStroke(),
      onCancel: () => this.#endLive(),
      canFingerWriteWithPen: () => options.tools().fingerWithPen,
      fingerOffset: () => (options.tools().fingerOffset ? FINGER_OFFSET : 0),
    })
    this.#drag = new DragInput(element, {
      onStart: (at) => this.#startSealDrag(at),
      onMove: (dx, dy) => this.#dragSeal(dx, dy),
      onEnd: () => this.#endSealDrag(true),
      onCancel: () => this.#endSealDrag(false),
    })
    const gestures = attachViewGestures(element, {
      canPinch: (now) => {
        this.#drag.cancel()
        return this.#input.yieldToPinch(now)
      },
      isFingerForMoving: () => this.#sealId === null && this.#input.isFingerForMoving,
      ignoresTouch: () => this.#input.isWritingWithPen,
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
    })
    this.#cancelGestures = gestures.cancel
    this.#cleanups.push(
      suppressNativeTouch(element),
      () => resize.disconnect(),
      () => abort.abort(),
      () => this.#input.dispose(),
      () => this.#drag.dispose(),
      () => gestures.dispose(),
    )
  }

  setSurface(surface: PaperSurface): void {
    const previous = this.#surface?.size
    this.#surface = surface
    this.#renderer.setSurface(surface)
    if (previous?.width !== surface.size.width || previous.height !== surface.size.height) {
      this.#settle = null
      this.#pinch = null
      this.#viewBefore = null
      this.#setView(fitView(surface.size, this.#area))
    }
    this.#requestFrame()
  }

  setGuides(guides: readonly GuideLine[]): void {
    this.#guides = guides
    this.#renderer.setGuides(guides)
    this.#requestFrame()
  }

  setStrokes(strokes: readonly Stroke[]): void {
    this.#strokes = strokes
    this.#renderer.setStrokes(strokes)
    this.#requestFrame()
  }

  /** 印を替える。selected があれば、筆の代わりにその印を動かす */
  setSeals(seals: readonly Seal[], selected: string | null): void {
    if (selected !== this.#sealId) this.#drag.cancel()
    this.#seals = seals
    this.#sealId = selected
    this.#applySeals()
  }

  /** 動かしている途中の印は、離すまで作品に反映せず、ここだけで動かす */
  #applySeals(): void {
    const to = this.#sealDrag?.to
    this.#renderer.setSeals(to ? this.#seals.map((seal) => (seal.id === this.#sealId ? { ...seal, ...to } : seal)) : this.#seals)
    this.#requestFrame()
  }

  #startSealDrag(at: Point): boolean {
    if (this.#sealId === null || this.#pinch) return false
    const point = toPaper(this.#view, at)
    const touched = this.#seals.findLast(
      ({ x, y, size }) => Math.hypot(point.x - x, point.y - y) < Math.max(size * 0.6, SEAL_REACH / this.#view.scale),
    )
    if (touched && touched.id !== this.#sealId) this.#options.onSealSelect(touched.id)
    // 印が指に隠れないよう、離れた所からでも動かせる
    const seal = this.#seals.find(({ id }) => id === this.#sealId)
    if (!seal) return false
    this.#settle = null
    this.#sealDrag = { from: seal, to: { x: seal.x, y: seal.y } }
    return true
  }

  #dragSeal(dx: number, dy: number): void {
    if (!this.#sealDrag || !this.#surface) return
    const { from } = this.#sealDrag
    const { width, height } = this.#surface.size
    const { scale } = this.#view
    this.#sealDrag.to = {
      x: Math.min(width, Math.max(0, from.x + dx / scale)),
      y: Math.min(height, Math.max(0, from.y + dy / scale)),
    }
    this.#applySeals()
  }

  #endSealDrag(isDone: boolean): void {
    const drag = this.#sealDrag
    this.#sealDrag = null
    if (drag && isDone && this.#sealId && (drag.to.x !== drag.from.x || drag.to.y !== drag.from.y)) {
      this.#options.onSealMove(this.#sealId, drag.to)
    }
    this.#applySeals()
  }

  /** 紙の一部を大きく見せる。null なら、その前の表示に戻す */
  focusOn(rect: (Size & Point) | null): void {
    if (!this.#surface) return
    const { size } = this.#surface
    if (rect) {
      this.#viewBefore ??= { view: this.#view, isFit: this.#isFit }
      this.#settleTo(focusView(rect, size, this.#area))
    } else if (this.#viewBefore) {
      const { view, isFit } = this.#viewBefore
      this.#viewBefore = null
      this.#settleTo(isFit ? fitView(size, this.#area) : clampView(view, size, this.#area))
    }
  }

  setTehon(content: TehonContent | null): void {
    this.stopTehon()
    this.#tehon = content
    this.#renderer.setTehon(content)
    this.#requestFrame()
  }

  setTehonPlace(place: TehonPlace): void {
    this.#tehonPlace = place
    this.#renderer.setTehonPlace(place)
    this.#requestFrame()
  }

  /** 筆順を再生する。step なら次の 1 画だけ。speed は 1 で書いたときの速さ */
  playTehon(mode: 'all' | 'step', speed: number): void {
    if (this.#tehon?.kind !== 'strokes' || this.#tehon.strokes.length === 0) return
    if (!this.#player || this.#player.isDone) this.#player = new TehonPlayer(this.#tehon.strokes)
    this.#player.play(mode, speed)
    this.#renderer.showPlayback(this.#tehon, this.#player.done)
    this.#playedAt = performance.now()
    this.#reportPlayback()
    this.#requestFrame()
  }

  /** 再生をやめ、書いた途中の線も消す */
  stopTehon(): void {
    if (!this.#player) return
    this.#player = null
    this.#renderer.stopPlayback()
    this.#options.onPlaybackChange(null)
    this.#requestFrame()
  }

  #reportPlayback(): void {
    const player = this.#player
    this.#options.onPlaybackChange(player && { isPlaying: player.isPlaying, done: player.done, total: player.total })
  }

  #advancePlayback(now: number): void {
    const player = this.#player
    if (!player?.isPlaying || this.#tehon?.kind !== 'strokes') return
    // 裏に回っていた間の分を、一気に進めない
    const { dabs, stroke, hasFinished } = player.advance(Math.min(100, now - this.#playedAt))
    this.#playedAt = now
    if (stroke) this.#renderer.paintPlayback(dabs, stroke)
    if (hasFinished) this.#renderer.showPlayback(this.#tehon, player.done)
    if (hasFinished || !player.isPlaying) this.#reportPlayback()
    this.#requestFrame()
  }

  /** 筆の性質を変えて、書いた線をすべて描き直す(?tune) */
  setBrushModel(model: BrushModel): void {
    this.#model = model
    this.#renderer.setBrushModel(model)
    this.#requestFrame()
  }

  /** 紙全体が見える表示に戻す */
  fit(): void {
    if (this.#surface && !this.#live) this.#settleTo(fitView(this.#surface.size, this.#area))
  }

  pan(dx: number, dy: number): void {
    if (!this.#surface || this.#live) return
    this.#settle = null
    this.#move(panView(this.#view, dx, dy, this.#surface.size, this.#area))
  }

  zoom(factor: number, pivot?: Point): void {
    if (!this.#surface || this.#live) return
    this.#settle = null
    const center = { x: this.#area.left + this.#area.width / 2, y: this.#area.top + this.#area.height / 2 }
    this.#move(zoomView(this.#view, factor, pivot ?? center, this.#surface.size, this.#area))
  }

  /** 試し書きの見本。size は写す範囲(mm)、width は出来上がりの幅(画素) */
  renderSample(strokes: readonly Stroke[], size: Size, width: number): ImageData | null {
    // 書いている間は、本体の描画を優先する
    return this.#live ? null : this.#renderer.renderSample(strokes, size, width)
  }

  /** 作品全体を小さく描いたもの */
  renderThumbnail(strokes: readonly Stroke[], surface: PaperSurface, width: number): ImageData | null {
    const height = (width * surface.size.height) / surface.size.width
    return this.#renderer.renderSample(strokes, surface.size, width, surface, width * height * 4)
  }

  /** 保存・共有する PNG。作っている間に紙や字を変えないこと */
  async renderImage(options: ImageOptions, signal: AbortSignal): Promise<Blob> {
    const size = this.#renderer.imageSize
    if (!size) throw new Error('紙がありません')
    return encodePng(size, (top, rows) => this.#renderer.renderImageRows(top, rows, options), signal)
  }

  renderSeal(seal: Seal, pixels: number): ImageData | null {
    return this.#live ? null : this.#renderer.renderSeal(seal, pixels)
  }

  renderSwatch(surface: Omit<PaperSurface, 'size'>, pixels: number, scale: number): ImageData | null {
    return this.#renderer.renderSwatch(surface, pixels, scale)
  }

  dispose(): void {
    cancelAnimationFrame(this.#frame)
    clearTimeout(this.#refineTimer)
    clearTimeout(this.#lostTimer)
    for (const cleanup of this.#cleanups) cleanup()
    this.#renderer.dispose()
  }

  #restore(): void {
    this.#renderer = new Renderer(this.#canvas)
    if (this.#surface) this.#renderer.setSurface(this.#surface)
    this.#renderer.setGuides(this.#guides)
    this.#renderer.setBrushModel(this.#model)
    this.#renderer.setStrokes(this.#strokes)
    this.#renderer.setSeals(this.#seals)
    this.stopTehon()
    this.#renderer.setTehon(this.#tehon)
    if (this.#tehonPlace) this.#renderer.setTehonPlace(this.#tehonPlace)
    // ここまで来れば描ける。途中で失敗したら、知らせが出るのに任せる
    clearTimeout(this.#lostTimer)
    this.#options.onLostChange(false)
    this.#requestFrame()
  }

  #startStroke(pointerType: string, hasPressure: boolean): StrokeRecorder | null {
    if (!this.#surface || this.#pinch || this.#sealId !== null) return null
    // 動いている途中で書き始めたら、その場で止める
    this.#settle = null
    this.#cancelStalePinch()
    const { brush, ink, gamma, calibrationOf } = this.#options.tools()
    const range = calibrationOf(pointerType)
    const recorder = new StrokeRecorder({
      brush,
      hasPressure,
      toPaper: (point) => toPaper(this.#view, point),
      sensitivity: { ...SENSITIVITY, ...(range !== 'none' && range), gamma },
      synthesis: this.synthesis,
      flick: this.flick,
      model: this.#model,
    })
    this.#live = { brush, ink, seed: createSeed(), recorder, tip: new BrushTip(brush, ink, this.#model), pending: [], predicted: [] }
    this.#options.onWritingChange(true)
    return recorder
  }

  /** ペンで書き始めたとき、先に触れていた手のひらを忘れる */
  #cancelStalePinch(): void {
    if (this.#input.isFingerForMoving) this.#cancelGestures()
  }

  #extendStroke(samples: readonly Sample[], predicted: readonly Sample[]): void {
    const live = this.#live
    if (!live) return
    for (const sample of samples) live.pending.push(...live.tip.add(sample))
    live.predicted = predicted
    this.#requestFrame()
  }

  #finishStroke(): void {
    const live = this.#live
    this.#endLive()
    if (!live || !this.#surface) return
    const { width, height } = this.#surface.size
    const { brush, ink, seed, recorder } = live
    const reach = brush.size
    const touchesPaper = recorder.samples.some(
      ({ x, y }) => x > -reach && y > -reach && x < width + reach && y < height + reach,
    )
    // 紙の外をなぞっただけの線は、取り消しの対象にもしない
    if (touchesPaper) this.#options.onStroke({ brush, ink, seed, samples: recorder.samples })
  }

  #endLive(): void {
    this.#live = null
    this.#renderer.clearLive()
    this.#options.onWritingChange(false)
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
      this.#advancePlayback(now)
      if (this.#live) {
        this.#input.tick(now)
        // 筆を止めている間も墨が溜まるため、離すまで毎フレーム描く
        this.#requestFrame()
      }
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
    const live = this.#live
    if (live) this.#renderer.paintLive(live.pending.splice(0), live)
    this.#renderer.render(this.#view, this.#viewport, {
      isMoving: this.#isMoving,
      live: live && { brush: live.brush, ink: live.ink, seed: live.seed, tail: live.tip.preview(live.predicted) },
      overview: this.#isFit ? null : this.#overview(),
    })
    this.#placeSealFrame()
    const now = performance.now()
    this.observer?.({
      view: this.#view,
      stroke: live ? { brush: live.brush, ink: live.ink, samples: live.recorder.samples } : (this.#strokes.at(-1) ?? null),
      isWriting: live !== null,
      interval: now - this.#drawnAt,
    })
    this.#drawnAt = now
    if (this.#isMoving) return
    // 動きが止まったときだけ付ける、紙の表示位置。テストと不具合の調査に使う
    const { scale, x, y } = this.#view
    const { width, height } = this.#surface.size
    this.#canvas.dataset.paperRect = [x, y, width * scale, height * scale].map((n) => n.toFixed(1)).join(' ')
  }

  #placeSealFrame(): void {
    if (!this.sealFrame) return
    const seal = this.#seals.find(({ id }) => id === this.#sealId)
    // 同じ値でも書き込むと DOM の変更になるので、書いている間は触らない
    if (this.sealFrame.hidden !== !seal) this.sealFrame.hidden = !seal
    if (!seal) return
    const { x, y } = toScreen(this.#view, this.#sealDrag?.to ?? seal)
    const side = seal.size * this.#view.scale + 12
    this.sealFrame.style.width = this.sealFrame.style.height = `${side}px`
    this.sealFrame.style.transform = `translate(${x - side / 2}px, ${y - side / 2}px) rotate(${seal.angle}rad)`
  }

  #overview(): Overview {
    const { size } = this.#surface!
    const scale = Math.min(OVERVIEW_SIZE.width / size.width, OVERVIEW_SIZE.height / size.height)
    const topLeft = toPaper(this.#view, { x: 0, y: 0 })
    const bottomRight = toPaper(this.#view, { x: this.#viewport.width, y: this.#viewport.height })
    const [left, top] = [Math.max(0, topLeft.x), Math.max(0, topLeft.y)]
    const [right, bottom] = [Math.min(size.width, bottomRight.x), Math.min(size.height, bottomRight.y)]
    return {
      rect: [this.#area.left, this.#area.top, size.width * scale, size.height * scale],
      visible: [left, top, Math.max(0, right - left), Math.max(0, bottom - top)],
    }
  }
}
