import type { BrushParams, Sample } from '../types'
import { BRUSH_MODEL, type BrushModel } from './model'

/** 離すときの向きを見る時間 */
const HEADING_MS = 50
const STEPS = 10
/** これより弱ければ、もう筆圧を抜き終えている。延ばすと先端に細いひげが出る */
const LIFTED_PRESSURE = 0.12
/** 細くなり方。1 より大きいと、始めはゆるく、終わりで急に細くなり、付け根に角が立たない */
const TAPER = 1.4
/** この勢いから、先を完全に細くする。それより弱い間は、とめとはらいの中間の形になる */
const FULL_TAPER_FORCE = 0.12

/**
 * 収筆。離す勢い(0..1)に応じて、線の先を細くした軌跡を返す。
 *
 * 先を延ばすだけでは、指の位置から大きくはみ出す。そこで、書き終えた所から少しさかのぼって
 * 細くし始め、延ばす長さは短くする。勢いが 0 なら、とめなので何も変えない。
 */
export function applyRelease(
  samples: readonly Sample[],
  brush: BrushParams,
  force: number,
  model: BrushModel = BRUSH_MODEL,
): Sample[] {
  const last = samples.at(-1)
  if (!last || samples.length < 3 || force <= 0 || last.pressure < LIFTED_PRESSURE) return [...samples]
  const heading = headingAtEnd(samples)
  if (heading === null) return [...samples]

  const radius = brush.size / 2
  // 弱いはらいは、延ばさずに細くするだけにする
  const extension = force ** 2 * model.releaseLength * radius
  const wanted = Math.max(0, (0.8 + model.taperLength * force) * radius)
  const { start, length: back } = walkBack(samples, wanted, heading)
  const total = back + extension
  if (total <= 0) return [...samples]
  const depth = Math.min(1, force / FULL_TAPER_FORCE)
  const thin = (distance: number) => 1 - depth * Math.min(1, distance / total) ** TAPER

  const result = samples.slice(0, start + 1)
  let travelled = 0
  for (let i = start + 1; i < samples.length; i++) {
    const [a, b] = [samples[i - 1]!, samples[i]!]
    travelled += Math.hypot(b.x - a.x, b.y - a.y)
    result.push({ ...b, pressure: b.pressure * thin(travelled) })
  }
  const bend = Math.min(0.3, Math.max(-0.3, turnBefore(samples, heading)))
  let { x, y } = last
  for (let i = 1; i <= STEPS; i++) {
    const t = i / STEPS
    x += (Math.cos(heading + bend * t) * extension) / STEPS
    y += (Math.sin(heading + bend * t) * extension) / STEPS
    result.push({ ...last, x, y, t: last.t + t * 40, pressure: last.pressure * thin(back + extension * t) })
  }
  return result
}

/** 終わりから wanted だけさかのぼる。折れや、はねの曲がり角より手前へは戻らない */
function walkBack(samples: readonly Sample[], wanted: number, heading: number): { start: number; length: number } {
  let length = 0
  let start = samples.length - 1
  while (start > 0 && length < wanted) {
    const [a, b] = [samples[start - 1]!, samples[start]!]
    const step = Math.hypot(b.x - a.x, b.y - a.y)
    if (step > 0.05 && Math.abs(angleBetween(Math.atan2(b.y - a.y, b.x - a.x), heading)) > Math.PI / 4) break
    length += step
    start--
  }
  return { start, length }
}

function headingBetween(samples: readonly Sample[], from: number, to: number): number | null {
  const last = samples.at(-1)!
  const at = (span: number) => samples.findLast((sample) => sample.t <= last.t - span) ?? samples[0]!
  const [a, b] = [at(from), at(to)]
  return Math.hypot(b.x - a.x, b.y - a.y) < 1e-6 ? null : Math.atan2(b.y - a.y, b.x - a.x)
}

const headingAtEnd = (samples: readonly Sample[]) => headingBetween(samples, HEADING_MS, 0)

/** 離す直前までの曲がり方。はらいの延長に引き継ぐ */
function turnBefore(samples: readonly Sample[], heading: number): number {
  const before = headingBetween(samples, HEADING_MS * 2, HEADING_MS)
  if (before === null) return 0
  const turn = angleBetween(before, heading)
  // 大きく向きが変わっているのは、はね。まっすぐ抜く
  return Math.abs(turn) > Math.PI / 4 ? 0 : turn
}

function angleBetween(from: number, to: number): number {
  const difference = to - from
  return Math.atan2(Math.sin(difference), Math.cos(difference))
}
