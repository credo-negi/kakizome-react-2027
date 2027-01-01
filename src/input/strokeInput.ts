import type { Sample } from '../engine/types'
import type { Point } from '../paper/viewport'
import { getPointerSamples, getPredictedPoints } from '../platform'
import { PressureDetector, tiltOf, type PressureRange } from './pressure'
import type { RawPoint, StrokeRecorder } from './StrokeRecorder'

export type StrokeInputHandlers = {
  /** 書き始める。今は書けないときは null を返す */
  onStart: (pointerType: string, hasPressure: boolean) => StrokeRecorder | null
  /** 調整ガイドの結果。まだ調べていなければ null で、届いた値から判定する */
  calibrationOf: (pointerType: string) => PressureRange | 'none' | null
  /** ペンの傾きを使うか */
  usesTilt: () => boolean
  onSamples: (samples: readonly Sample[], predicted: readonly Sample[]) => void
  onFinish: (recorder: StrokeRecorder) => void
  onCancel: () => void
  /** ペンを使っている間も、指で書けるようにするか */
  canFingerWriteWithPen: () => boolean
  /** 指で書くとき、筆先を指よりどれだけ上に出すか(CSS px) */
  fingerOffset: () => number
}

type ActiveStroke = {
  pointerId: number
  pointerType: string
  recorder: StrokeRecorder
  origin: DOMRect
  start: Point
  startedAt: number
  /** 書き始めから、いちばん離れた距離(CSS px) */
  moved: number
  pressures: number[]
}

/** 予測点が無いときに、どれだけ先まで線を延ばして見せるか */
const EXTRAPOLATE_MS = 10
/** 予測が外れたときに目立たないよう、使う点を絞る */
const PREDICTED_POINTS = 2

/** 筆として動く 1 本のポインターを追う */
export class StrokeInput {
  readonly #element: HTMLElement
  readonly #handlers: StrokeInputHandlers
  readonly #detector = new PressureDetector()
  readonly #abort = new AbortController()
  #active: ActiveStroke | null = null
  #hasUsedPen = false

  constructor(element: HTMLElement, handlers: StrokeInputHandlers) {
    this.#element = element
    this.#handlers = handlers
    const { signal } = this.#abort
    element.addEventListener('pointerdown', (event) => this.#handleDown(event), { signal })
    element.addEventListener('pointermove', (event) => this.#handleMove(event), { signal })
    element.addEventListener('pointerup', (event) => this.#handleUp(event), { signal })
    element.addEventListener('pointercancel', (event) => this.#handleCancel(event), { signal })
  }

  get isWriting(): boolean {
    return this.#active !== null
  }

  get isWritingWithPen(): boolean {
    return this.#active?.pointerType === 'pen'
  }

  /** ペンを使っている人の指は、紙を動かすために使う */
  get isFingerForMoving(): boolean {
    return this.#hasUsedPen && !this.#handlers.canFingerWriteWithPen()
  }

  /**
   * 2 本目の指が触れた。1 本目がまだ書き始めていなければ、線を捨てて譲る。
   * 書いている途中なら譲らず、2 本目は無視される。
   */
  yieldToPinch(now: number): boolean {
    const active = this.#active
    if (!active) return true
    if (active.pointerType !== 'touch') return false
    const elapsed = now - active.startedAt
    const hasBegun = !((elapsed <= 120 && active.moved <= 30) || (elapsed <= 300 && active.moved <= 8))
    if (hasBegun) return false
    this.cancel()
    return true
  }

  /** フレームごとに呼ぶ。筆を止めている間も墨が溜まる */
  tick(now: number): void {
    const sample = this.#active?.recorder.dwell(now)
    if (sample) this.#handlers.onSamples([sample], [])
  }

  cancel(): void {
    if (!this.#active) return
    this.#active = null
    this.#handlers.onCancel()
  }

  dispose(): void {
    this.#abort.abort()
    this.#active = null
  }

  #handleDown(event: PointerEvent): void {
    if (event.pointerType === 'pen') {
      this.#hasUsedPen = true
      // ペンより先に触れた手のひらの線は、書き損じとして捨てる
      if (this.#active?.pointerType === 'touch') this.cancel()
    }
    if (this.#active || event.button !== 0) return
    if (event.pointerType === 'touch' && this.isFingerForMoving) return
    const calibration = this.#handlers.calibrationOf(event.pointerType)
    const hasPressure = calibration ? calibration !== 'none' : this.#detector.hasPressure(event.pointerType)
    const recorder = this.#handlers.onStart(event.pointerType, hasPressure)
    if (!recorder) return
    try {
      // 紙の外へ出ても、離すまで追い続ける
      this.#element.setPointerCapture(event.pointerId)
    } catch {
      // 合成したイベントでは捕捉できない。捕捉なしでも書ける
    }
    this.#active = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      recorder,
      origin: this.#element.getBoundingClientRect(),
      start: { x: event.clientX, y: event.clientY },
      startedAt: event.timeStamp,
      moved: 0,
      pressures: [event.pressure],
    }
    this.#handlers.onSamples([recorder.add(this.#toRaw(event, this.#active))], [])
  }

  #handleMove(event: PointerEvent): void {
    const active = this.#active
    if (event.pointerId !== active?.pointerId) return
    active.moved = Math.max(active.moved, Math.hypot(event.clientX - active.start.x, event.clientY - active.start.y))
    const samples = getPointerSamples(event).map((each) => {
      active.pressures.push(each.pressure)
      return active.recorder.add(this.#toRaw(each, active))
    })
    const predicted = getPredictedPoints(event)
      .slice(0, PREDICTED_POINTS)
      .map((each) => active.recorder.predict(this.#toRaw(each, active)))
    this.#handlers.onSamples(samples, predicted.length > 0 ? predicted : active.recorder.extrapolate(EXTRAPOLATE_MS))
  }

  #handleUp(event: PointerEvent): void {
    const active = this.#active
    if (event.pointerId !== active?.pointerId) return
    this.#active = null
    this.#detector.learn(active.pointerType, active.pressures)
    active.recorder.end(event.timeStamp)
    this.#handlers.onFinish(active.recorder)
  }

  /** OS による中断。書いた所までを残し、はらいは付けない */
  #handleCancel(event: PointerEvent): void {
    const active = this.#active
    if (event.pointerId !== active?.pointerId) return
    this.#active = null
    this.#handlers.onFinish(active.recorder)
  }

  #toRaw(event: PointerEvent, { origin, pointerType }: ActiveStroke): RawPoint {
    const offset = pointerType === 'touch' ? this.#handlers.fingerOffset() : 0
    return {
      x: event.clientX - origin.left,
      y: event.clientY - origin.top - offset,
      t: event.timeStamp,
      pressure: event.pressure,
      tilt: this.#handlers.usesTilt() ? tiltOf(event) : null,
    }
  }
}
