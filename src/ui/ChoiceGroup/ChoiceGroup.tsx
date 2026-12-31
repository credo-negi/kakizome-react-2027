import { useId } from 'react'
import styles from './ChoiceGroup.module.scss'

export type ChoiceGroupProps<T extends string> = {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

/**
 * M3 Expressive の connected button group で、1 つだけ選ぶもの。
 * 中身はラジオボタンなので、矢印キーでの移動と読み上げはブラウザに任せられる。
 */
export function ChoiceGroup<T extends string>({ label, options, value, onChange }: ChoiceGroupProps<T>) {
  const name = useId()
  return (
    <fieldset className={styles.root}>
      <legend>{label}</legend>
      <div className={styles.group}>
        {options.map((option) => (
          <label key={option.value} className={styles.option}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
