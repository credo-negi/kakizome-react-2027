import { useId, type ComponentPropsWithRef, type CSSProperties } from 'react'
import styles from './Slider.module.scss'

export type SliderProps = Omit<
  ComponentPropsWithRef<'input'>,
  'type' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'step' | 'className' | 'style' | 'children'
> & {
  label: string
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  step?: number
  /** 画面と読み上げの両方に使う、単位付きの値 */
  format?: (value: number) => string
}

/** M3 Expressive の Slider(XS)。寸法と色は androidx の SliderTokens に従う */
export function Slider({ label, value, onChange, min, max, step = 1, format = String, id, ref, ...rest }: SliderProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const fraction = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0
  const text = format(value)

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <label htmlFor={inputId}>{label}</label>
        <output htmlFor={inputId} className={styles.value}>
          {text}
        </output>
      </div>
      <div className={styles.control} style={{ '--fraction': fraction } as CSSProperties}>
        <input
          {...rest}
          ref={ref}
          id={inputId}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={text}
          onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
          // シートの中で動かしたとき、シート自体が一緒に動かないようにする
          onPointerDown={(event) => {
            event.stopPropagation()
            rest.onPointerDown?.(event)
          }}
        />
        <span className={styles.active} />
        <span className={styles.handle} />
        <span className={styles.inactive} />
      </div>
    </div>
  )
}
