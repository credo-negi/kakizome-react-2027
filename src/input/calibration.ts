import type { PressureRange } from './pressure'

/** 弱い線と強い線の差がこれより小さければ、筆圧を測れていない */
const MIN_DIFFERENCE = 0.08

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length / 2
  return sorted.length % 2 === 1 ? sorted[Math.floor(middle)]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

/**
 * 弱く書いた線と強く書いた線の筆圧から、使う範囲を決める。
 * 弱い線でも消えない太さが残り、強い線でほぼいちばん太くなるようにする。
 */
export function calibrate(light: readonly number[], firm: readonly number[]): PressureRange | 'none' {
  const [weak, strong] = [median(light), median(firm)]
  const difference = strong - weak
  if (!(difference >= MIN_DIFFERENCE)) return 'none'
  return { low: Math.max(0, weak - difference * 0.35), high: Math.min(1, strong + difference * 0.1) }
}
