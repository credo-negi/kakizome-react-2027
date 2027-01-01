import { applyRelease } from '../engine/brush/release'
import type { BrushModel } from '../engine/brush/model'
import type { BrushParams, Sample } from '../engine/types'
import type { Point } from '../paper/viewport'
import type { PressureRange } from './pressure'
import { FLICK, flickForce, type FlickParams } from './flick'

/** 端末から届いたままの点。位置は CSS px、時刻はミリ秒 */
export type RawPoint = {
  x: number
  y: number
  t: number
  pressure: number
  /** 傾きが取れない端末では null */
  tilt: { azimuth: number; altitude: number } | null
}

/** 筆圧の無い端末で、速さから筆圧を作るための値(docs/brush-engine.md の 2) */
export type SynthesisParams = {
  min: number
  max: number
  /** 線が細くなり始める速さの目安(画面上の mm/秒) */
  speed: number
  /** 太さが変わるまでの時間(ミリ秒) */
  lag: number
}

export const SYNTHESIS: Readonly<SynthesisParams> = { min: 0.25, max: 0.8, speed: 100, lag: 50 }

/** 筆圧の感度。low 以下を 0、high 以上を 1 とし、間を gamma で曲げる */
export type Sensitivity = PressureRange & { gamma: number }

export const SENSITIVITY: Readonly<Sensitivity> = { low: 0.02, high: 0.9, gamma: 0.9 }

/** 設定の感度(0..100、標準 50)を曲がり方にする。大きいほど、軽い力で太くなる */
export function gammaOf(sensitivity: number): number {
  return SENSITIVITY.gamma * 2 ** ((50 - sensitivity) / 35)
}

/** CSS px と画面上の mm の比(96dpi) */
const PX_PER_SCREEN_MM = 96 / 25.4
/** これより長く点が届かなければ、筆を止めているとみなす */
const DWELL_MS = 40
/** 書いている途中で止めたとき、それまでの太さからどれだけ膨らむか */
const DWELL_SWELL = 0.05
/** 起筆とみなす時間。この間は、押さえた分だけ太くなる */
const ATTACK_MS = 200

/** ペンの傾きを、設定した筆の向きよりどれだけ優先するか。1 にすると、筆記用の持ち方では穂先が上を向きすぎる */
const TILT_TRUST = 0.4
/** 筆圧をならす時間(ミリ秒)。ゆっくりのときは手の震えを消し、速いときは抜く動きに遅れない */
const PRESSURE_LAG = { still: 75, fast: 10 }

/** 離す直前のこの時間は、ならす前の筆圧に合わせて抜く。遅れたままだと先端が丸く残る */
const LIFT_MS = 80
/** 離した位置まで線を届かせるとき、ずれを振り分ける時間 */
const CATCH_UP_MS = 90

/** 傾きが取れないときに仮定する、軸の立ち具合 */
const DEFAULT_ALTITUDE = (55 * Math.PI) / 180

export type RecorderOptions = {
  brush: BrushParams
  hasPressure: boolean
  toPaper: (point: Point) => Point
  synthesis?: SynthesisParams
  sensitivity?: Sensitivity
  flick?: FlickParams
  model?: BrushModel
}

/** 端末から届く点を、筆の軌跡(Sample)に変える。1 画ごとに作る */
export class StrokeRecorder {
  readonly samples: Sample[] = []
  readonly #options: RecorderOptions
  readonly #smoothX = new OneEuro()
  readonly #smoothY = new OneEuro()
  #startedAt = 0
  #lastRaw: RawPoint | null = null
  readonly #raws: RawPoint[] = []
  /** ならした、ペンの筆圧 */
  #measured: number | null = null
  /** samples と同じ並びの、ならす前の筆圧 */
  readonly #unsmoothed: number[] = []
  /** 最後に筆圧を計算した時刻 */
  #lastTime = 0
  #speed = 0
  #pressure = 0.08
  /** 動いているときの筆圧の平均。とめで玉のように膨らむのを抑える */
  #cruise: number | null = null

  constructor(options: RecorderOptions) {
    this.#options = options
  }

  add(raw: RawPoint): Sample {
    const previous = this.#lastRaw
    if (!previous) {
      this.#startedAt = raw.t
      this.#lastTime = raw.t
    } else {
      const elapsed = raw.t - previous.t
      if (elapsed > 0) {
        const speed = (Math.hypot(raw.x - previous.x, raw.y - previous.y) / PX_PER_SCREEN_MM / elapsed) * 1000
        this.#speed += (speed - this.#speed) * (1 - Math.exp(-elapsed / 25))
      }
    }
    this.#lastRaw = raw
    this.#raws.push(raw)
    return this.#record(raw, Math.max(raw.t, this.#lastTime))
  }

  /** 筆を止めている間も墨が溜まるように、フレームごとに呼ぶ */
  dwell(now: number): Sample | null {
    if (!this.#lastRaw || now - Math.max(this.#lastRaw.t, this.#lastTime) < DWELL_MS / 2) return null
    if (now - this.#lastRaw.t < DWELL_MS) return null
    this.#speed = 0
    return this.#record(this.#lastRaw, now)
  }

  /** 筆を離す。最後の位置まで線を届かせ、勢いに応じて先を細くする */
  end(now: number): void {
    if (!this.#lastRaw) return
    if (now - this.#lastRaw.t >= DWELL_MS) this.#speed = 0
    this.#record(this.#lastRaw, Math.max(now, this.#lastTime))
    this.#catchUp(this.#lastRaw)
    this.#followLift()
    const { brush, model, flick = FLICK } = this.#options
    const released = applyRelease(this.samples, brush, flickForce(this.#raws, now, flick), model)
    this.samples.splice(0, this.samples.length, ...released)
  }

  /**
   * ならしたために遅れている線を、離した位置まで届かせる。
   * 最後の 1 点だけを動かすと細いひげが出るので、終わりの区間全体に少しずつ振り分ける。
   */
  #catchUp(raw: RawPoint): void {
    const last = this.samples.at(-1)!
    const target = this.#options.toPaper(raw)
    const [dx, dy] = [target.x - last.x, target.y - last.y]
    this.samples.forEach((sample, i) => {
      const weight = Math.max(0, 1 - (last.t - sample.t) / CATCH_UP_MS) ** 2
      this.samples[i] = { ...sample, x: sample.x + dx * weight, y: sample.y + dy * weight }
    })
  }

  /** 力を抜いて離したペンの線を、抜いた分だけ細くする */
  #followLift(): void {
    if (!this.#options.hasPressure) return
    const end = this.samples.at(-1)!.t
    this.samples.forEach((sample, i) => {
      const weight = Math.min(1, Math.max(0, 1 - (end - sample.t) / LIFT_MS))
      const lifted = Math.min(sample.pressure, this.#unsmoothed[i]!)
      this.samples[i] = { ...sample, pressure: sample.pressure + (lifted - sample.pressure) * weight }
    })
  }

  /** 端末が予測した点を、仮の表示のための点に変える。記録には残さない */
  predict(raw: RawPoint): Sample {
    const last = this.samples.at(-1)!
    const from = this.#options.toPaper(this.#lastRaw!)
    const to = this.#options.toPaper(raw)
    return { ...last, x: last.x + to.x - from.x, y: last.y + to.y - from.y, t: Math.max(last.t, raw.t - this.#startedAt) }
  }

  /** ms ミリ秒先の位置の推定。仮の表示だけに使う */
  extrapolate(ms: number): Sample[] {
    const [a, b] = [this.samples.at(-2), this.samples.at(-1)]
    if (!a || !b || b.t <= a.t) return []
    const ratio = Math.min(1, ms / (b.t - a.t))
    return [{ ...b, x: b.x + (b.x - a.x) * ratio, y: b.y + (b.y - a.y) * ratio, t: b.t + ms }]
  }

  #record(raw: RawPoint, time: number): Sample {
    const { toPaper } = this.#options
    const elapsed = time - this.#lastTime
    this.#lastTime = time
    const smooth = {
      x: this.#smoothX.next(raw.x, elapsed),
      y: this.#smoothY.next(raw.y, elapsed),
    }
    const { x, y } = toPaper(smooth)
    const sample: Sample = {
      x,
      y,
      t: time - this.#startedAt,
      pressure: this.#pressureOf(raw, elapsed),
      azimuth: this.#azimuthOf(raw),
      altitude: raw.tilt?.altitude ?? DEFAULT_ALTITUDE,
    }
    this.samples.push(sample)
    return sample
  }

  /** 筆の軸が倒れている方位。穂先の向きの反対側になる */
  #azimuthOf({ tilt }: RawPoint): number {
    const usual = this.#options.brush.angle + Math.PI
    if (!tilt) return usual
    const mix = (of: (angle: number) => number) => of(usual) * (1 - TILT_TRUST) + of(tilt.azimuth) * TILT_TRUST
    return Math.atan2(mix(Math.sin), mix(Math.cos))
  }

  #pressureOf(raw: RawPoint, elapsed: number): number {
    const { low, high, gamma } = this.#options.sensitivity ?? SENSITIVITY
    if (this.#options.hasPressure) {
      const pressure = Math.min(1, Math.max(0, (raw.pressure - low) / (high - low))) ** gamma
      const lag = PRESSURE_LAG.fast + (PRESSURE_LAG.still - PRESSURE_LAG.fast) * Math.exp(-this.#speed / 60)
      this.#unsmoothed.push(pressure)
      this.#measured ??= pressure
      this.#measured += (pressure - this.#measured) * (1 - Math.exp(-elapsed / lag))
      return this.#measured
    }
    const { min, max, speed, lag } = this.#options.synthesis ?? SYNTHESIS
    let target = min + (max - min) * Math.exp(-this.#speed / speed)
    if (this.#lastTime - this.#startedAt > ATTACK_MS) {
      this.#cruise ??= this.#pressure
      target = Math.min(target, this.#cruise + DWELL_SWELL)
      this.#cruise += (this.#pressure - this.#cruise) * (1 - Math.exp(-elapsed / 400))
    }
    this.#pressure += (target - this.#pressure) * (1 - Math.exp(-elapsed / lag))
    // 指には本当の筆圧が無いが、感度の設定は同じように効かせる
    return this.#pressure ** (gamma / SENSITIVITY.gamma)
  }
}

/** 速さの変化にどれだけ早く応じるか(Hz)。低いと、はねや、はらいの始まりで線が指から遅れる */
const DERIVATIVE_CUTOFF = 12

/**
 * 手の震えを抑える平滑化。ゆっくり動くほど強く、速いほど弱くかけて、遅れを抑える。
 * Casiez ほか「1€ Filter」(CHI 2012)の考え方による。
 */
class OneEuro {
  readonly #minCutoff = 2.5
  readonly #beta = 0.05
  /** これより遅い動き(CSS px/秒)は、手の震えかもしれないので追わない */
  readonly #tremorSpeed = 80
  #value: number | null = null
  #speed = 0
  #lastInput = 0

  next(input: number, elapsed: number): number {
    if (this.#value === null) {
      this.#value = input
      this.#lastInput = input
      return input
    }
    if (elapsed <= 0) return this.#value
    const seconds = elapsed / 1000
    const rate = (cutoff: number) => 1 - Math.exp(-2 * Math.PI * cutoff * seconds)
    this.#speed += ((input - this.#lastInput) / seconds - this.#speed) * rate(DERIVATIVE_CUTOFF)
    this.#lastInput = input
    this.#value += (input - this.#value) * rate(this.#minCutoff + this.#beta * Math.max(0, Math.abs(this.#speed) - this.#tremorSpeed))
    return this.#value
  }
}
