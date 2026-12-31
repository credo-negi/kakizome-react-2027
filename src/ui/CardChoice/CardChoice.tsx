import { useId, type ReactNode } from 'react'
import styles from './CardChoice.module.scss'

export type CardChoiceProps<T extends string> = {
  label: string
  options: readonly { value: T; label: string; detail?: string; preview: ReactNode }[]
  value: T
  onChange: (value: T) => void
}

/** 見本を見比べて 1 つ選ぶもの。中身はラジオボタン */
export function CardChoice<T extends string>({ label, options, value, onChange }: CardChoiceProps<T>) {
  const name = useId()
  return (
    <fieldset className={styles.root}>
      <legend>{label}</legend>
      <div className={styles.grid}>
        {options.map((option) => (
          <label key={option.value} className={styles.card}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span className={styles.preview} aria-hidden="true">
              {option.preview}
            </span>
            <span className={styles.label}>{option.label}</span>
            {option.detail && <span className={styles.detail}>{option.detail}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
