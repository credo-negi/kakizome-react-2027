import { useState, type PointerEvent } from 'react'
import { calibrate, median } from '../../input/calibration'
import { getPointerSamples } from '../../platform'
import { useSettings, type Calibration } from '../../state/settings'
import { Button, Dialog } from '../../ui'
import styles from './panels.module.scss'

const LINES = 3
/** これより点が少ない線は、触れただけとみなす */
const MIN_POINTS = 4

type Kind = 'pen' | 'touch'
type Line = { kind: Kind; pressure: number; points: string }

/** 弱く・強く書いてもらい、使う人の力の範囲に合わせる */
export function PressureGuide({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} closeOnScrimClick={false}>
      {/* 開くたびに最初から始める */}
      {open && <Guide onClose={() => onOpenChange(false)} />}
    </Dialog>
  )
}

function Guide({ onClose }: { onClose: () => void }) {
  const [lines, setLines] = useState<Line[]>([])
  const [message, setMessage] = useState('')
  const isDone = lines.length === LINES * 2
  const isFirm = lines.length >= LINES

  function addLine(line: Line) {
    if (lines[0] && lines[0].kind !== line.kind) {
      setMessage('指かペンのどちらか一方で書いてください。最初からやり直します。')
      setLines([])
      return
    }
    setMessage('')
    const next = [...lines, line]
    setLines(next)
    if (next.length < LINES * 2) return
    const pressures = next.map(({ pressure }) => pressure)
    const { calibration, update } = useSettings.getState()
    update({ calibration: { ...calibration, [line.kind]: calibrate(pressures.slice(0, LINES), pressures.slice(LINES)) } })
  }

  const kind = lines[0]?.kind
  const result = useSettings((state) => (isDone && kind ? state.calibration[kind] : null))

  return (
    <>
      <Dialog.Headline>{isDone ? '調整が終わりました' : `${isFirm ? '強い' : '弱い'}力で線を 3 本`}</Dialog.Headline>
      <Dialog.SupportingText>
        <div className={styles.guide}>
          <p aria-live="polite">
            {isDone
              ? resultText(result)
              : message || (isFirm ? '枠の中に、いちばん太くしたいときの力で書いてください。' : '枠の中に、細い線を書くつもりで、軽く書いてください。')}
          </p>
          {!isDone && <Pad lines={isFirm ? lines.slice(LINES) : lines} onLine={addLine} onMouse={() => setMessage('マウスでは力を測れません。指かペンで書いてください。')} />}
          {!isDone && <p className={styles.note}>{`${lines.length % LINES} / ${LINES} 本`}</p>}
        </div>
      </Dialog.SupportingText>
      <Dialog.Actions>
        {isDone ? (
          <>
            <Button variant="text" onClick={() => setLines([])}>もう一度</Button>
            <Button onClick={onClose}>閉じる</Button>
          </>
        ) : (
          <Button variant="text" onClick={onClose}>やめる</Button>
        )}
      </Dialog.Actions>
    </>
  )
}

function resultText(result: Calibration): string {
  return result === 'none'
    ? 'この端末では力の強さを測れないようです。これからは、書く速さで太さを変えます。'
    : '力の範囲を合わせました。次に書く線から変わります。'
}

type PadProps = { lines: readonly Line[]; onLine: (line: Line) => void; onMouse: () => void }

function Pad({ lines, onLine, onMouse }: PadProps) {
  const [current, setCurrent] = useState<{ id: number; pressures: number[]; points: string[] } | null>(null)

  function pointsOf(event: PointerEvent<SVGSVGElement>) {
    const { left, top } = event.currentTarget.getBoundingClientRect()
    return getPointerSamples(event.nativeEvent).map((each) => ({
      pressure: each.pressure,
      point: `${(each.clientX - left).toFixed(1)},${(each.clientY - top).toFixed(1)}`,
    }))
  }

  function handleDown(event: PointerEvent<SVGSVGElement>) {
    event.stopPropagation()
    if (event.pointerType === 'mouse') onMouse()
    if (current || event.pointerType === 'mouse') return
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // 合成したイベントでは捕捉できない
    }
    setCurrent({ id: event.pointerId, pressures: [], points: pointsOf(event).map(({ point }) => point) })
  }

  function handleMove(event: PointerEvent<SVGSVGElement>) {
    if (current?.id !== event.pointerId) return
    const added = pointsOf(event)
    setCurrent({
      id: current.id,
      pressures: [...current.pressures, ...added.map(({ pressure }) => pressure)],
      points: [...current.points, ...added.map(({ point }) => point)],
    })
  }

  function handleEnd(event: PointerEvent<SVGSVGElement>) {
    if (current?.id !== event.pointerId) return
    setCurrent(null)
    if (event.type === 'pointercancel' || current.pressures.length < MIN_POINTS) return
    onLine({ kind: event.pointerType === 'pen' ? 'pen' : 'touch', pressure: median(current.pressures), points: current.points.join(' ') })
  }

  return (
    <svg className={styles.pad} data-testid="pressure-pad" onPointerDown={handleDown} onPointerMove={handleMove} onPointerUp={handleEnd} onPointerCancel={handleEnd}>
      {lines.map(({ points }, i) => <polyline key={i} points={points} />)}
      {current && <polyline points={current.points.join(' ')} />}
    </svg>
  )
}
