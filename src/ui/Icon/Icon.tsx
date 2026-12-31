import type { IconName } from './icons'
import styles from './Icon.module.scss'

export type IconProps = {
  name: IconName
  size?: number
  filled?: boolean
}

export function Icon({ name, size = 24, filled = false }: IconProps) {
  return (
    <span
      aria-hidden="true"
      className={`material-symbols-outlined ${styles.icon}`}
      style={{ fontSize: size, fontVariationSettings: `'FILL' ${filled ? 1 : 0}` }}
    >
      {name}
    </span>
  )
}
