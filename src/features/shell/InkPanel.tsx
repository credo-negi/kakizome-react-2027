import type { RefObject } from 'react'
import { useMode } from '../../state/mode'
import { currentTools, useSettings } from '../../state/settings'
import { Slider } from '../../ui'
import type { PaperStage } from '../stage/PaperStage'
import { BrushSample } from './BrushSample'
import styles from './panels.module.scss'
import { SwitchRow } from './SwitchRow'

const percent = (value: number) => `${value}%`

export function InkPanel({ stageRef }: { stageRef: RefObject<PaperStage | null> }) {
  const settings = useSettings()
  const { manualInk, name, update } = settings
  const isNaming = useMode((state) => state.isNaming)
  const { ink } = currentTools(settings, isNaming)
  const slider = (key: 'density' | 'dryness' | 'bleed', label: string, min: number, format: (value: number) => string) => (
    <Slider
      label={label}
      value={Math.round(ink[key] * 100)}
      onChange={(value) => {
        const next = { ...ink, [key]: value / 100 }
        update(isNaming ? { name: { ...name, ink: next } } : { ink: next })
      }}
      min={min}
      max={100}
      step={5}
      format={format}
    />
  )
  return (
    <div className={styles.stack}>
      <BrushSample stageRef={stageRef} />
      {slider('density', '墨の濃さ', 15, (value) => `${value < 45 ? '淡墨' : value < 80 ? '中墨' : '濃墨'} ${value}%`)}
      {slider('dryness', 'かすれ', 0, (value) => (value === 0 ? 'なし' : percent(value)))}
      {slider('bleed', 'にじみ', 0, (value) => (value === 0 ? 'なし' : percent(value)))}
      {isNaming && <p className={styles.note}>名前用の小筆の設定です。大筆とは別に覚えます。</p>}
      {!isNaming && <SwitchRow
        label="墨を自分でつける"
        detail="書くほど墨が減ってかすれます。切のときは、1 画ごとに少しずつ戻ります"
        checked={manualInk}
        onChange={(value) => update({ manualInk: value })}
      />}
    </div>
  )
}
