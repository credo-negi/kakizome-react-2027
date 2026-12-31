import { useId } from 'react'
import { useSettings } from '../../state/settings'
import { Slider, Switch } from '../../ui'
import styles from './panels.module.scss'

export function BrushPanel() {
  const { brush, fingerOffset, fingerWithPen, update } = useSettings()
  return (
    <div className={styles.stack}>
      <Slider
        label="筆の太さ"
        value={brush.size}
        onChange={(size) => update({ brush: { ...brush, size } })}
        min={3}
        max={60}
        format={(value) => `${value} mm`}
      />
      <Slider
        label="筆先の向き"
        value={Math.round((brush.angle * 180) / Math.PI) - 180}
        onChange={(degrees) => update({ brush: { ...brush, angle: ((degrees + 180) * Math.PI) / 180 } })}
        min={0}
        max={90}
        format={(value) => (value === 0 ? '真左' : value === 90 ? '真上' : `左から上へ ${value}°`)}
      />
      <SwitchRow
        label="筆先を指の上に出す"
        detail="指で隠れずに、書いている所が見えます"
        checked={fingerOffset}
        onChange={(value) => update({ fingerOffset: value })}
      />
      <SwitchRow
        label="ペンを使っていても指で書く"
        detail="切のときは、ペンを使い始めると、指は紙を動かすだけになります"
        checked={fingerWithPen}
        onChange={(value) => update({ fingerWithPen: value })}
      />
    </div>
  )
}

type SwitchRowProps = { label: string; detail: string; checked: boolean; onChange: (checked: boolean) => void }

function SwitchRow({ label, detail, checked, onChange }: SwitchRowProps) {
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
