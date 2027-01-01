import { playHand, type Hand } from '../engine/fixtures/hands'
import type { Stroke } from '../engine/types'
import { StrokeRecorder, type RecorderOptions } from './StrokeRecorder'

/** 手の動きは 100mm 四方で作ってある */
const HAND_SIZE = 100
/** スマホで半紙全体を表示したときの、1mm あたりの CSS px */
const SCREEN_SCALE = 1.3

export type HandPlace = {
  /** 左上の位置と、100mm 四方をどの大きさで書くか(mm) */
  left: number
  top: number
  size: number
}

/** 基準の手の動きを、実際の入力と同じ道筋で線にする。見本と書き味の調整に使う */
export function handStroke(
  hand: Hand,
  { left, top, size }: HandPlace,
  options: Omit<RecorderOptions, 'toPaper'> & Pick<Stroke, 'ink' | 'seed'>,
): Stroke {
  const { ink, seed, ...recorderOptions } = options
  const scale = (size / HAND_SIZE) * SCREEN_SCALE
  const recorder = new StrokeRecorder({
    ...recorderOptions,
    toPaper: ({ x, y }) => ({ x: x / SCREEN_SCALE + left, y: y / SCREEN_SCALE + top }),
  })
  const points = playHand(hand, 120)
  for (const { x, y, t, pressure } of points) recorder.add({ x: x * scale, y: y * scale, t, pressure, tilt: null })
  recorder.end(points.at(-1)!.t + 4)
  return { id: '', layer: 'main', seed, brush: options.brush, ink, samples: recorder.samples }
}
