import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { getPointerSamples } from '../../platform'
import styles from './DebugPage.module.scss'

type Reading = {
  pointerType: string
  pressure: number
  minPressure: number
  maxPressure: number
  altitudeAngle: number | undefined
  azimuthAngle: number | undefined
  tiltX: number
  tiltY: number
  samplesPerEvent: number
  samplesPerSecond: number
}

const degrees = (radians: number | undefined) =>
  radians === undefined ? 'なし' : `${((radians * 180) / Math.PI).toFixed(0)}°`

/** 触れている間の入力値を表示する。値は離した後も残す */
export function PointerProbe() {
  const [reading, setReading] = useState<Reading | null>(null)
  const latest = useRef<Reading | null>(null)
  const activeId = useRef<number | null>(null)
  const times = useRef<number[]>([])
  const frame = useRef(0)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  function record(event: PointerEvent, isStart: boolean) {
    const samples = getPointerSamples(event)
    const pressures = samples.map((s) => s.pressure)
    const now = event.timeStamp
    if (isStart) times.current = []
    times.current.push(...samples.map(() => now))
    times.current = times.current.filter((t) => t > now - 1000)
    const previous = isStart ? null : latest.current
    latest.current = {
      pointerType: event.pointerType,
      pressure: event.pressure,
      minPressure: Math.min(previous?.minPressure ?? 1, ...pressures),
      maxPressure: Math.max(previous?.maxPressure ?? 0, ...pressures),
      altitudeAngle: event.altitudeAngle,
      azimuthAngle: event.azimuthAngle,
      tiltX: event.tiltX,
      tiltY: event.tiltY,
      samplesPerEvent: samples.length,
      samplesPerSecond: times.current.length,
    }
    // 入力ごとではなく、1 フレームに 1 回だけ描き直す
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => setReading(latest.current))
  }

  function start(event: ReactPointerEvent<HTMLDivElement>) {
    if (activeId.current !== null) return
    activeId.current = event.pointerId
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // 合成したイベントでは捕捉できない。捕捉なしでも値は読める
    }
    record(event.nativeEvent, true)
  }

  function move(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerId === activeId.current) record(event.nativeEvent, false)
  }

  function end(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerId === activeId.current) activeId.current = null
  }

  return (
    <>
      <div
        className={styles.pad}
        data-testid="pad"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        ここを指やペンでなぞってください
      </div>
      {reading && (
        <dl className={styles.table} data-testid="reading">
          <Row label="入力の種類" value={reading.pointerType} />
          <Row label="筆圧" value={reading.pressure.toFixed(3)} />
          <Row
            label="筆圧の範囲"
            value={`${reading.minPressure.toFixed(3)} 〜 ${reading.maxPressure.toFixed(3)}`}
          />
          <Row label="立ち具合 / 方位" value={`${degrees(reading.altitudeAngle)} / ${degrees(reading.azimuthAngle)}`} />
          <Row label="傾き X / Y" value={`${reading.tiltX}° / ${reading.tiltY}°`} />
          <Row label="1 回に届いた点" value={String(reading.samplesPerEvent)} />
          <Row label="直近 1 秒の点" value={String(reading.samplesPerSecond)} />
        </dl>
      )}
    </>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
