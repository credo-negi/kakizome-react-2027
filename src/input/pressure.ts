export const FULL_CIRCLE = Math.PI * 2

/** 使う筆圧の範囲。low 以下を 0、high 以上を 1 とみなす */
export type PressureRange = { low: number; high: number }

/**
 * 端末が本当に筆圧を測っているかを、届いた値から判定する。
 *
 * 筆圧の無い端末も 0.5 や 1 などの決まった値を返すため、値の有無では分からない。
 * 1 画の途中で太さの決め方が変わらないよう、結果は次のストロークから使う。
 */
export class PressureDetector {
  readonly #hasPressure = new Map<string, boolean>([['pen', true]])

  hasPressure(pointerType: string): boolean {
    return this.#hasPressure.get(pointerType) ?? false
  }

  learn(pointerType: string, pressures: readonly number[]): void {
    if (pointerType === 'mouse' || pressures.length < 12) return
    const range = Math.max(...pressures) - Math.min(...pressures)
    const kinds = new Set(pressures).size
    if (kinds === 1) this.#hasPressure.set(pointerType, false)
    // 指の筆圧は、触れた面積から作ったわずかな揺れのことがある。はっきり変わるときだけ信じる
    else if (kinds >= 5 && range > (pointerType === 'pen' ? 0.02 : 0.2)) this.#hasPressure.set(pointerType, true)
  }
}

/** ペンの傾き。angle の API が無ければ tilt から求め、どちらも無ければ null */
export function tiltOf(event: {
  pointerType: string
  altitudeAngle?: number
  azimuthAngle?: number
  tiltX: number
  tiltY: number
}): { azimuth: number; altitude: number } | null {
  if (event.pointerType !== 'pen') return null
  if (event.altitudeAngle !== undefined && event.azimuthAngle !== undefined) {
    return { azimuth: event.azimuthAngle, altitude: event.altitudeAngle }
  }
  if (event.tiltX === 0 && event.tiltY === 0) return null
  const [x, y] = [Math.tan((event.tiltX * Math.PI) / 180), Math.tan((event.tiltY * Math.PI) / 180)]
  return { azimuth: Math.atan2(y, x), altitude: Math.atan(1 / Math.hypot(x, y)) }
}
