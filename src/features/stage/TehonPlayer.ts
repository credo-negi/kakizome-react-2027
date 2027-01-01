import { BrushTip } from '../../engine/brush/BrushTip'
import type { Dab, Stroke } from '../../engine/types'

/** 画と画の間(ミリ秒)。書いたときの間は残していないので、一定にする */
const GAP_MS = 350

export type PlayerStep = {
  dabs: Dab[]
  /** dabs を描く線 */
  stroke: Stroke | null
  /** この 1 歩で 1 画を書き終えた */
  hasFinished: boolean
}

/** お手本の線を、書いたときの時間に沿って進める */
export class TehonPlayer {
  readonly #strokes: readonly Stroke[]
  #done = 0
  #clock = 0
  #tip: BrushTip | null = null
  #next = 0
  #mode: 'all' | 'step' | null = null
  #speed = 1

  constructor(strokes: readonly Stroke[]) {
    this.#strokes = strokes
  }

  get done(): number {
    return this.#done
  }

  get total(): number {
    return this.#strokes.length
  }

  get isDone(): boolean {
    return this.#done >= this.#strokes.length
  }

  get isPlaying(): boolean {
    return this.#mode !== null
  }

  /** 止まっていた続きから進める */
  play(mode: 'all' | 'step', speed: number): void {
    this.#mode = mode
    this.#speed = speed
  }

  /** ms だけ進める。1 度に進むのは、長くても今の 1 画の終わりまで */
  advance(ms: number): PlayerStep {
    const stroke = this.#strokes[this.#done]
    if (!stroke || !this.#mode) return { dabs: [], stroke: null, hasFinished: false }
    this.#clock += ms * this.#speed
    this.#tip ??= new BrushTip(stroke.brush, stroke.ink)
    const dabs: Dab[] = []
    const { samples } = stroke
    while (this.#next < samples.length && samples[this.#next]!.t <= this.#clock) dabs.push(...this.#tip.add(samples[this.#next++]!))
    if (this.#next < samples.length) return { dabs, stroke, hasFinished: false }
    this.#done++
    this.#clock = -GAP_MS
    this.#tip = null
    this.#next = 0
    if (this.#mode === 'step' || this.isDone) this.#mode = null
    return { dabs, stroke, hasFinished: true }
  }
}
