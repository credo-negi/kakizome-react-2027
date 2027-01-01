import { useEffect, useRef, type RefObject } from 'react'
import { HANDS } from '../../engine/fixtures/hands'
import { handStroke } from '../../input/handStroke'
import { gammaOf, SENSITIVITY } from '../../input/StrokeRecorder'
import { usePaper } from '../../state/paper'
import { useMode } from '../../state/mode'
import { currentTools, useSettings } from '../../state/settings'
import type { PaperStage } from '../stage/PaperStage'
import styles from './panels.module.scss'

/** 見本の画素。表示の 2 倍以上にして、細い筋もにじまずに見せる */
const PIXELS = 720
/** 見本に写す高さと幅の比 */
const RATIO = 0.48

/** 今の設定で書いた見本。紙に書くときと同じ計算で描く */
export function BrushSample({ stageRef }: { stageRef: RefObject<PaperStage | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const settings = useSettings()
  const paper = usePaper()
  const isNaming = useMode((state) => state.isNaming)
  const { brush, ink } = currentTools(settings, isNaming)
  // 太い筆では広い範囲を写す。それ以外は同じ縮尺にして、太さの違いが見えるようにする
  const width = Math.max(isNaming ? 40 : 120, Math.ceil((brush.size * 4) / 10) * 10)

  useEffect(() => {
    // スライダーを動かしている間は、1 フレームに 1 回だけ描く
    const frame = requestAnimationFrame(() => {
      const options = {
        brush,
        hasPressure: !matchMedia('(pointer: coarse)').matches,
        sensitivity: { ...SENSITIVITY, gamma: gammaOf(settings.pressureSensitivity) },
      }
      const scale = width / 120
      const strokes = [
        handStroke(HANDS.横画, { left: 4 * scale, top: -5 * scale, size: 66 * scale }, { ...options, seed: 1, ink: { ...ink, load: 1 } }),
        // 墨が減ったところから書き、かすれ方も見せる
        handStroke(HANDS.左はらい, { left: 74 * scale, top: 4 * scale, size: 48 * scale }, { ...options, seed: 2, ink: { ...ink, load: 0.38 } }),
      ]
      const image = stageRef.current?.renderSample(strokes, { width, height: width * RATIO }, PIXELS)
      if (image) canvas.current?.getContext('2d')?.putImageData(image, 0, 0)
    })
    return () => cancelAnimationFrame(frame)
  })

  return (
    <figure className={styles.sample}>
      <canvas ref={canvas} width={PIXELS} height={Math.round(PIXELS * RATIO)} data-paper={paper.texture} role="img" aria-label="今の筆と墨で書いた見本" />
      <figcaption className={styles.note}>見本(横幅 約 {width} mm)</figcaption>
    </figure>
  )
}
