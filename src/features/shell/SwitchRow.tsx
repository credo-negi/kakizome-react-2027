import { useId } from 'react'
import { Switch } from '../../ui'
import styles from './panels.module.scss'

type SwitchRowProps = { label: string; detail: string; checked: boolean; onChange: (checked: boolean) => void }

export function SwitchRow({ label, detail, checked, onChange }: SwitchRowProps) {
  const detailId = useId()
  const switchId = useId()
  return (
    <div className={styles.switchRow}>
      <div>
        <label htmlFor={switchId}>{label}</label>
        <p id={detailId} className={styles.note}>{detail}</p>
      </div>
      <Switch id={switchId} aria-describedby={detailId} checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </div>
  )
}
