import { playHand, type Hand } from '../../engine/fixtures/hands'
import type { BrushModel } from '../../engine/brush/model'
import type { Sample } from '../../engine/types'
import type { FlickParams } from '../../input/flick'
import { StrokeRecorder, type SynthesisParams } from '../../input/StrokeRecorder'
import { createId, createSeed } from '../../platform'
import { useArtwork } from '../../state/artwork'
import { useSettings } from '../../state/settings'

/** 手の動きは 100mm 四方で作ってある */
const HAND_SIZE = 100
/** スマホで半紙全体を表示したときの、1mm あたりの CSS px */
const SCREEN_SCALE = 1.3

export type WriteOptions = {
  hasPressure: boolean
  /** 字の左上の位置と大きさ(mm) */
  left: number
  top: number
  size: number
  synthesis?: SynthesisParams
  flick?: FlickParams
  model?: BrushModel
  hz?: number
}

/** 基準の手の動きを、実際の入力と同じ道筋で書く */
export function writeHands(hands: readonly Hand[], options: WriteOptions): void {
  const { hasPressure, left, top, size, synthesis, flick, model, hz = 120 } = options
  const { brush, ink: settings } = useSettings.getState()
  const scale = size / HAND_SIZE
  for (const hand of hands) {
    const recorder = new StrokeRecorder({
      brush,
      hasPressure,
      toPaper: ({ x, y }) => ({ x: x / SCREEN_SCALE + left, y: y / SCREEN_SCALE + top }),
      ...(synthesis && { synthesis }),
      ...(flick && { flick }),
      ...(model && { model }),
    })
    const points = playHand(hand, hz)
    for (const { x, y, t, pressure } of points) {
      recorder.add({ x: x * scale * SCREEN_SCALE, y: y * scale * SCREEN_SCALE, t, pressure, tilt: null })
    }
    recorder.end(points.at(-1)!.t + 4)
    const samples: readonly Sample[] = recorder.samples
    const { load, add } = useArtwork.getState()
    const ink = { ...settings, load }
    add({ id: createId(), layer: 'main', seed: createSeed(), brush, ink, samples })
  }
}
