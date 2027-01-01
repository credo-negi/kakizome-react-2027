import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import styles from './AngleDial.module.scss'

export type AngleDialProps = {
  label: string
  /** 度。右が 0、下が 90、左が 180、上が 270 */
  value: number
  onChange: (value: number) => void
  /** 読み上げに使う、向きの名前 */
  format: (value: number) => string
}

const wrap = (degrees: number) => ((Math.round(degrees) % 360) + 360) % 360

/** 筆を真上から見た図を回して、向きを決めるつまみ */
export function AngleDial({ label, value, onChange, format }: AngleDialProps) {
  const element = useRef<HTMLDivElement>(null)

  function follow(event: PointerEvent) {
    const { left, top, width, height } = element.current!.getBoundingClientRect()
    const [x, y] = [event.clientX - left - width / 2, event.clientY - top - height / 2]
    // 中心の近くでは向きが定まらず、つまみが暴れる
    if (Math.hypot(x, y) > 10) onChange(wrap((Math.atan2(y, x) * 180) / Math.PI))
  }

  function handleKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 45, PageDown: -45 }[event.key]
    if (step === undefined) return
    event.preventDefault()
    onChange(wrap(value + step))
  }

  return (
    <div
      ref={element}
      className={styles.dial}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={wrap(value)}
      aria-valuetext={format(value)}
      onKeyDown={handleKeyDown}
      onPointerDown={(event) => {
        // シートの中で回したとき、シート自体が一緒に動かないようにする
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
        follow(event)
      }}
      onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && follow(event)}
    >
      <svg viewBox="-50 -50 100 100" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <line key={i} x1={42} x2={i % 2 === 0 ? 37 : 39} transform={`rotate(${i * 45})`} className={styles.tick} />
        ))}
        {/* 腹の円と、右を向いた穂先 */}
        <path d="M34 0 C22 -4 14 -14 0 -14 A14 14 0 0 0 0 14 C14 14 22 4 34 0 Z" transform={`rotate(${value})`} className={styles.brush} />
      </svg>
    </div>
  )
}
