import type { Point } from '../paper/viewport'

type TimedPoint = Point & { t: number }

/** 筆を離す勢いを測るための値。速さは画面上の CSS px/秒 */
export type FlickParams = {
  /** これより遅ければ、とめ */
  slow: number
  /** これより速ければ、いちばん強いはらい */
  fast: number
  /** 直前の最高速に対して、ここまで落ちていれば、とめ */
  braked: number
}

export const FLICK: Readonly<FlickParams> = { slow: 120, fast: 1200, braked: 0.55 }

/** 速さを測る時間。短いと 60Hz の端末で点が足りず、長いと緩めたことに気付けない */
const WINDOW_MS = 32
/** 緩めたかどうかを比べる、直前の範囲 */
const LOOK_BACK_MS = 160
/** 最後の点からこれだけ空いていれば、止めてから離している */
const PAUSE_MS = 28

/**
 * 筆を離す勢い。0 がとめ、1 がいちばん強いはらい。
 *
 * 手の動きなので、紙の上の長さや筆の太さではなく、画面上の速さで測る。
 * 急いで書くと、とめでも速さは残る。そこで、離す前に緩めたかどうかも見る。
 */
export function flickForce(points: readonly TimedPoint[], releasedAt: number, params: FlickParams = FLICK): number {
  const last = points.at(-1)
  if (!last || points.length < 3 || releasedAt - last.t > PAUSE_MS) return 0
  const speed = speedAt(points, last.t)
  let peak = speed
  for (const { t } of points) {
    if (t >= last.t - LOOK_BACK_MS && t - WINDOW_MS >= points[0]!.t) peak = Math.max(peak, speedAt(points, t))
  }
  const kept = smoothstep(params.braked, params.braked + 0.3, speed / peak)
  return kept * Math.min(1, Math.max(0, (speed - params.slow) / (params.fast - params.slow)))
}

function speedAt(points: readonly TimedPoint[], t: number): number {
  const [a, b] = [positionAt(points, t - WINDOW_MS), positionAt(points, t)]
  return b.t > a.t ? (Math.hypot(b.x - a.x, b.y - a.y) / (b.t - a.t)) * 1000 : 0
}

function positionAt(points: readonly TimedPoint[], t: number): TimedPoint {
  let i = points.length - 1
  while (i > 0 && points[i - 1]!.t >= t) i--
  const [a, b] = [points[i - 1], points[i]!]
  if (!a || b.t <= t || b.t === a.t) return b
  const u = Math.max(0, (t - a.t) / (b.t - a.t))
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, t: a.t + (b.t - a.t) * u }
}

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
