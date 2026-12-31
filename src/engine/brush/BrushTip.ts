import type { BrushParams, Dab, InkParams, Sample, Stroke } from '../types'
import { drynessOf, INK_MODEL, wetnessOf, type InkState } from './ink'
import { BRUSH_MODEL, type BrushModel } from './model'

type TipState = InkState & {
  x: number
  y: number
  /** 腹から穂先への向き。向きが変わる途中では長さが 1 より短くなる */
  dirX: number
  dirY: number
  /** 前の Dab からの移動距離 */
  travelled: number
  lastRadius: number
  /** 進む向き。急に回って毛の筋が乱れないよう、少し遅れて付いてくる */
  headingX: number
  headingY: number
  distance: number
}

/** 同じ位置とみなす距離(mm) */
const SAME_PLACE = 1e-3

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * 軌跡から、筆が紙に触れる形(Dab)を順に作る。
 *
 * 点が届くたびに add を呼ぶ。曲線を決めるのに次の点が要るため、最後の区間だけは
 * finish まで確定しない。その間の見た目は preview で得る。
 * 同じ点の列からは、呼び出しの区切り方に関わらず、必ず同じ Dab の列ができる。
 */
export class BrushTip {
  readonly #brush: BrushParams
  readonly #ink: InkParams
  readonly #model: BrushModel
  /** 未確定の区間を決めるのに要る、直近の 3 点 */
  #recent: Sample[] = []
  #state: TipState | null = null

  constructor(brush: BrushParams, ink: InkParams, model: BrushModel = BRUSH_MODEL) {
    this.#brush = brush
    this.#ink = ink
    this.#model = model
  }

  add(sample: Sample): Dab[] {
    const dabs: Dab[] = []
    this.#state ??= this.#land(sample, dabs)
    this.#recent.push(sample)
    const [p0, p1, p2, p3] = this.#window(sample)
    if (p0 && p1 && p2 && p3) this.#travel(this.#state, p0, p1, p2, p3, dabs)
    if (this.#recent.length > 3) this.#recent.shift()
    return dabs
  }

  /** 最後の区間と、その先の予測点を仮に描いた形。状態は変えない */
  preview(predicted: readonly Sample[] = []): Dab[] {
    if (!this.#state) return []
    const dabs: Dab[] = []
    this.#runOut({ ...this.#state }, [...this.#recent, ...predicted], dabs)
    return dabs
  }

  /** 今の墨の残量 */
  get load(): number {
    return this.#state?.load ?? this.#ink.load
  }

  finish(): Dab[] {
    if (!this.#state) return []
    const dabs: Dab[] = []
    this.#runOut(this.#state, this.#recent, dabs)
    this.#recent = []
    return dabs
  }

  /** 新しい点が届いて確定する区間(p1 → p2)と、その前後の点 */
  #window(newest: Sample): (Sample | undefined)[] {
    const points = this.#recent
    const n = points.length
    if (n < 3) return []
    return [points[n - 4] ?? points[n - 3], points[n - 3], points[n - 2], newest]
  }

  /** まだ確定していない区間を、最後の点まで進める */
  #runOut(state: TipState, points: readonly Sample[], dabs: Dab[]): void {
    const known = Math.min(points.length, this.#recent.length)
    for (let i = Math.max(0, known - 2); i < points.length - 1; i++) {
      const p1 = points[i]!
      const p2 = points[i + 1]!
      this.#travel(state, points[i - 1] ?? p1, p1, p2, points[i + 2] ?? p2, dabs)
    }
  }

  #land(sample: Sample, dabs: Dab[]): TipState {
    const lean = this.#leanOf(sample)
    // 軸がほぼ垂直なら傾きからは決まらないので、設定した筆の向きを使う
    const angle = lean > 0.15 ? sample.azimuth + Math.PI : this.#brush.angle
    const state: TipState = {
      x: sample.x,
      y: sample.y,
      dirX: Math.cos(angle),
      dirY: Math.sin(angle),
      travelled: 0,
      lastRadius: 0,
      headingX: -Math.cos(angle),
      headingY: -Math.sin(angle),
      distance: 0,
      load: this.#ink.load,
      speed: 0,
    }
    dabs.push(this.#stamp(state, sample.pressure))
    return state
  }

  #leanOf({ altitude }: Pick<Sample, 'altitude'>): number {
    return this.#model.lean * Math.cos(altitude)
  }

  /** p1 から p2 までを、前後の点を通る滑らかな曲線(centripetal Catmull-Rom)で進める */
  #travel(state: TipState, p0: Sample, p1: Sample, p2: Sample, p3: Sample, dabs: Dab[]): void {
    const chord = Math.hypot(p2.x - p1.x, p2.y - p1.y)
    const radius = this.#brush.size / 2
    const fine = Math.max(0.05, radius * 0.04)
    // 止まったまま押し込む・力を抜くときも、形の変化を追えるように分ける
    const steps = Math.min(600, Math.max(1, Math.ceil(chord / fine), Math.ceil(Math.abs(p2.pressure - p1.pressure) / 0.03)))
    const elapsed = (p2.t - p1.t) / 1000
    const speed = elapsed > 0 ? chord / elapsed / radius : 0
    const [m1x, m1y, m2x, m2y] = tangents(p0, p1, p2, p3, chord)
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const [h1, h2, h3, h4] = hermite(t)
      this.#move(state, {
        x: chord < SAME_PLACE ? p2.x : h1 * p1.x + h2 * m1x + h3 * p2.x + h4 * m2x,
        y: chord < SAME_PLACE ? p2.y : h1 * p1.y + h2 * m1y + h3 * p2.y + h4 * m2y,
        pressure: lerp(p1.pressure, p2.pressure, t),
        // 方位は 0 と 2π をまたぐため、向きの長さ 1 の矢印として混ぜる
        leanX: lerp(Math.cos(p1.azimuth), Math.cos(p2.azimuth), t),
        leanY: lerp(Math.sin(p1.azimuth), Math.sin(p2.azimuth), t),
        lean: lerp(this.#leanOf(p1), this.#leanOf(p2), t),
        speed,
      }, dabs)
    }
  }

  #move(
    state: TipState,
    to: { x: number; y: number; pressure: number; leanX: number; leanY: number; lean: number; speed: number },
    dabs: Dab[],
  ): void {
    const [dx, dy] = [to.x - state.x, to.y - state.y]
    const distance = Math.hypot(dx, dy)
    const radius = this.#radiusOf(to.pressure)
    if (distance > 1e-6) {
      const settle = 1 - Math.exp(-distance / (this.#brush.size / 4))
      state.headingX = lerp(state.headingX, dx / distance, settle)
      state.headingY = lerp(state.headingY, dy / distance, settle)
      state.speed = lerp(state.speed, to.speed, settle)
      state.distance += distance
      state.load = Math.max(0, state.load - (distance * 2 * radius) / (INK_MODEL.capacity * (this.#brush.size / 2) ** 2))
      // 毛は進む向きの後ろへ引きずられ、軸の倒れた側の反対へも寄る
      const targetX = -dx / distance - to.leanX * to.lean
      const targetY = -dy / distance - to.leanY * to.lean
      const length = Math.hypot(targetX, targetY)
      if (length > 0.05) {
        const rate = 1 - Math.exp(-distance / (this.#model.follow * (this.#brush.size / 2)))
        state.dirX = lerp(state.dirX, targetX / length, rate)
        state.dirY = lerp(state.dirY, targetY / length, rate)
      }
    }
    state.x = to.x
    state.y = to.y
    state.travelled += distance
    const hasMoved = state.travelled >= Math.max(0.1, radius * 0.12)
    const hasSwollen = Math.abs(radius - state.lastRadius) >= Math.max(0.05, radius * 0.04)
    if (hasMoved || hasSwollen) dabs.push(this.#stamp(state, to.pressure))
  }

  #radiusOf(pressure: number): number {
    return (this.#brush.size / 2) * Math.min(1, Math.max(0, pressure)) ** this.#model.swell
  }

  #stamp(state: TipState, pressure: number): Dab {
    const radius = this.#radiusOf(pressure)
    const reach = (this.#brush.size / 2) * this.#model.tipLength * Math.min(1, Math.max(0, pressure))
    state.travelled = 0
    state.lastRadius = radius
    const dryness = drynessOf(state, pressure, this.#ink.dryness)
    const heading = Math.hypot(state.headingX, state.headingY) || 1
    return {
      x: state.x,
      y: state.y,
      radius,
      tipX: state.x + state.dirX * reach,
      tipY: state.y + state.dirY * reach,
      tipRadius: radius * this.#model.tipRoundness,
      headingX: state.headingX / heading,
      headingY: state.headingY / heading,
      distance: state.distance,
      dryness,
      wetness: wetnessOf(state, dryness),
    }
  }
}

function hermite(t: number): [number, number, number, number] {
  const t2 = t * t
  const t3 = t2 * t
  return [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, -2 * t3 + 3 * t2, t3 - t2]
}

/**
 * 区間の両端での曲線の向き。
 * 隣の点が同じ位置(筆を止めた所)なら角とみなし、丸めずに折る。
 */
function tangents(p0: Sample, p1: Sample, p2: Sample, p3: Sample, chord: number): [number, number, number, number] {
  const before = Math.hypot(p1.x - p0.x, p1.y - p0.y)
  const after = Math.hypot(p3.x - p2.x, p3.y - p2.y)
  const d = Math.sqrt(chord)
  const along = (a: number, b: number, c: number, da: number, db: number) =>
    d * ((b - a) / da - (c - a) / (da + db) + (c - b) / db)
  const straight = [p2.x - p1.x, p2.y - p1.y] as const
  if (chord < SAME_PLACE) return [0, 0, 0, 0]
  const start =
    before < SAME_PLACE
      ? straight
      : ([along(p0.x, p1.x, p2.x, Math.sqrt(before), d), along(p0.y, p1.y, p2.y, Math.sqrt(before), d)] as const)
  const end =
    after < SAME_PLACE
      ? straight
      : ([along(p1.x, p2.x, p3.x, d, Math.sqrt(after)), along(p1.y, p2.y, p3.y, d, Math.sqrt(after))] as const)
  return [...start, ...end]
}

/** 書き終えたストロークの Dab をすべて作る */
export function dabsOf({ brush, ink, samples }: Pick<Stroke, 'brush' | 'ink' | 'samples'>, model?: BrushModel): Dab[] {
  const tip = new BrushTip(brush, ink, model)
  const dabs = samples.flatMap((sample) => tip.add(sample))
  dabs.push(...tip.finish())
  return dabs
}

/** 書き終えたときの墨の残量 */
export function loadAfter({ brush, ink, samples }: Pick<Stroke, 'brush' | 'ink' | 'samples'>): number {
  const tip = new BrushTip(brush, ink)
  for (const sample of samples) tip.add(sample)
  tip.finish()
  return tip.load
}
