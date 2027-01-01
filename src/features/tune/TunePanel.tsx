import { useEffect, useRef, useState, type RefObject } from 'react'
import { dabsOf } from '../../engine/brush/BrushTip'
import { BRUSH_MODEL, type BrushModel } from '../../engine/brush/model'
import { EI, HANDS, type Hand } from '../../engine/fixtures/hands'
import { FLICK, type FlickParams } from '../../input/flick'
import { handStroke } from '../../input/handStroke'
import { SYNTHESIS, type SynthesisParams } from '../../input/StrokeRecorder'
import { createId, createSeed } from '../../platform'
import { useArtwork } from '../../state/artwork'
import { currentBrush, useSettings } from '../../state/settings'
import { Button, Slider, Switch } from '../../ui'
import type { PaperStage, StageFrame } from '../stage/PaperStage'
import styles from './TunePanel.module.scss'

type Range<K> = { key: K; label: string; min: number; max: number; step: number }

const MODEL_RANGES: Range<keyof BrushModel>[] = [
  { key: 'swell', label: '筆圧と太さの曲がり', min: 0.3, max: 2, step: 0.05 },
  { key: 'tipLength', label: '穂先の長さ', min: 0, max: 3, step: 0.1 },
  { key: 'tipRoundness', label: '穂先の丸み', min: 0, max: 1, step: 0.02 },
  { key: 'follow', label: '穂先の遅れ', min: 0.1, max: 3, step: 0.1 },
  { key: 'lean', label: '傾きの影響', min: 0, max: 2, step: 0.1 },
  { key: 'releaseLength', label: 'はらいを延ばす長さ', min: 0, max: 4, step: 0.1 },
  { key: 'taperLength', label: 'はらいを細くし始める所', min: 0, max: 5, step: 0.1 },
]

const SYNTHESIS_RANGES: Range<keyof SynthesisParams>[] = [
  { key: 'min', label: '指: いちばん細いとき', min: 0.05, max: 0.6, step: 0.05 },
  { key: 'max', label: '指: いちばん太いとき', min: 0.4, max: 1, step: 0.05 },
  { key: 'speed', label: '指: 細くなる速さ', min: 20, max: 400, step: 10 },
  { key: 'lag', label: '指: 太さが変わる時間', min: 10, max: 200, step: 10 },
]

const FLICK_RANGES: Range<keyof FlickParams>[] = [
  { key: 'slow', label: 'はらいになる速さ', min: 100, max: 1000, step: 25 },
  { key: 'fast', label: 'はらいが最も強くなる速さ', min: 800, max: 3000, step: 50 },
  { key: 'braked', label: 'とめとみなす緩め方', min: 0, max: 0.7, step: 0.05 },
]

/** 書き味を調整するための開発用の画面(?tune) */
export default function TunePanel({ stageRef }: { stageRef: RefObject<PaperStage | null> }) {
  const [model, setModel] = useState<BrushModel>(BRUSH_MODEL)
  const [synthesis, setSynthesis] = useState<SynthesisParams>(SYNTHESIS)
  const [flick, setFlick] = useState<FlickParams>(FLICK)
  const [isOpen, setIsOpen] = useState(true)
  const [showsShapes, setShowsShapes] = useState(false)
  const [exported, setExported] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const timing = useRef<HTMLParagraphElement>(null)

  useEffect(() => stageRef.current?.setBrushModel(model), [model, stageRef])
  useEffect(() => {
    if (stageRef.current) Object.assign(stageRef.current, { synthesis, flick })
  }, [synthesis, flick, stageRef])
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const element = canvas.current!
    const intervals: number[] = []
    stage.observer = (frame) => {
      if (showsShapes) drawShapes(element, frame, model)
      if (!frame.isWriting) {
        intervals.length = 0
        return
      }
      intervals.push(frame.interval)
      // 描き直しで計測を乱さないよう、React を通さずに書く
      const recent = intervals.slice(2).slice(-120)
      if (recent.length === 0 || !timing.current) return
      const mean = recent.reduce((sum, each) => sum + each, 0) / recent.length
      timing.current.textContent = `書いている間: 平均 ${mean.toFixed(1)}ms、最長 ${Math.max(...recent).toFixed(1)}ms`
    }
    stage.setStrokes(useArtwork.getState().strokes)
    return () => {
      stage.observer = null
      element.getContext('2d')!.clearRect(0, 0, element.width, element.height)
    }
  }, [showsShapes, model, stageRef])

  function writeAll(hasPressure: boolean) {
    useArtwork.getState().clear()
    const place = (hands: readonly Hand[], left: number, top: number, size: number) => {
      for (const hand of hands) {
        const settings = useSettings.getState()
        const { load, add } = useArtwork.getState()
        const options = { brush: currentBrush(settings), ink: { ...settings.ink, load }, seed: createSeed() }
        add({ ...handStroke(hand, { left, top, size }, { ...options, hasPressure, synthesis, flick, model }), id: createId() })
      }
    }
    place(EI, 46, 8, 150)
    Object.values(HANDS).forEach((hand, i) => place([hand], 6 + (i % 4) * 58, 172 + Math.floor(i / 4) * 76, 56))
  }

  function exportParameters() {
    setExported(JSON.stringify({ model, synthesis, flick, lastStroke: useArtwork.getState().strokes.at(-1) ?? null }))
  }

  return (
    <>
      <canvas ref={canvas} className={styles.shapes} />
      <aside className={styles.panel} data-open={isOpen}>
        <Button variant="text" onClick={() => setIsOpen(!isOpen)}>{isOpen ? '調整を閉じる' : '調整'}</Button>
        {isOpen && (
          <div className={styles.content}>
            <p ref={timing} className={styles.timing}>書くと、1 フレームの時間を示します</p>
            <Button variant="outlined" onClick={() => writeAll(false)}>指で書く</Button>
            <Button variant="outlined" onClick={() => writeAll(true)}>ペンで書く</Button>
            <label className={styles.toggle}>
              筆の形を重ねる
              <Switch checked={showsShapes} onChange={(event) => setShowsShapes(event.target.checked)} />
            </label>
            {MODEL_RANGES.map(({ key, ...range }) => (
              <Slider key={key} {...range} value={model[key]} onChange={(value) => setModel({ ...model, [key]: value })} />
            ))}
            {SYNTHESIS_RANGES.map(({ key, ...range }) => (
              <Slider key={key} {...range} value={synthesis[key]} onChange={(value) => setSynthesis({ ...synthesis, [key]: value })} />
            ))}
            {FLICK_RANGES.map(({ key, ...range }) => (
              <Slider key={key} {...range} value={flick[key]} onChange={(value) => setFlick({ ...flick, [key]: value })} />
            ))}
            <Button variant="text" onClick={exportParameters}>値と最後の線を書き出す</Button>
            {exported && <textarea readOnly value={exported} onFocus={(event) => event.target.select()} aria-label="書き出した値" />}
          </div>
        )}
      </aside>
    </>
  )
}

/** 入力点(青)、腹(赤)、穂先の向き(緑)を重ねて描く */
function drawShapes(canvas: HTMLCanvasElement, { view, stroke }: StageFrame, model: BrushModel) {
  const { clientWidth, clientHeight } = canvas
  canvas.width = clientWidth * devicePixelRatio
  canvas.height = clientHeight * devicePixelRatio
  if (!stroke) return
  const context = canvas.getContext('2d')!
  const scale = view.scale * devicePixelRatio
  context.setTransform(scale, 0, 0, scale, view.x * devicePixelRatio, view.y * devicePixelRatio)
  context.lineWidth = 1 / view.scale
  for (const [i, dab] of dabsOf(stroke, model).entries()) {
    if (i % 4 !== 0) continue
    context.strokeStyle = 'rgb(255 60 60 / 0.7)'
    context.beginPath()
    context.arc(dab.x, dab.y, dab.radius, 0, Math.PI * 2)
    context.stroke()
    context.strokeStyle = 'rgb(0 190 90 / 0.9)'
    context.beginPath()
    context.moveTo(dab.x, dab.y)
    context.lineTo(dab.tipX, dab.tipY)
    context.stroke()
  }
  context.fillStyle = 'rgb(60 120 255)'
  for (const { x, y } of stroke.samples) context.fillRect(x - 1 / view.scale, y - 1 / view.scale, 2 / view.scale, 2 / view.scale)
}
