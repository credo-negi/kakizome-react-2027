import { useState, type RefObject } from 'react'
import { capabilities } from '../../platform'
import { useMode } from '../../state/mode'
import { currentTools, useSettings, type BrushKind } from '../../state/settings'
import { BRUSH_SIZE, NAME_BRUSH_SIZE } from '../../state/settingsSchema'
import { AngleDial, Button, ChoiceGroup, Slider } from '../../ui'
import type { PaperStage } from '../stage/PaperStage'
import { BrushSample } from './BrushSample'
import styles from './panels.module.scss'
import { PressureGuide } from './PressureGuide'
import { SwitchRow } from './SwitchRow'

const KINDS: { value: BrushKind; label: string }[] = [
  { value: 'large', label: '大筆' },
  { value: 'medium', label: '中筆' },
  { value: 'small', label: '小筆' },
]

const ANGLES = [
  { value: '180', label: '左' },
  { value: '207', label: '標準' },
  { value: '225', label: '左上' },
  { value: '270', label: '上' },
]

const DIRECTIONS = ['右', '右下', '下', '左下', '左', '左上', '上', '右上']

function directionOf(degrees: number): string {
  const name = DIRECTIONS[Math.round(degrees / 45) % 8]!
  return degrees % 45 === 0 ? name : `${name}寄り`
}

export function BrushPanel({ stageRef }: { stageRef: RefObject<PaperStage | null> }) {
  const settings = useSettings()
  const { brushKind, brushSizes, name, useTilt, pressureSensitivity, fingerOffset, fingerWithPen, update } = settings
  const [isGuideOpen, setIsGuideOpen] = useState(false)
  const isNaming = useMode((state) => state.isNaming)
  const { brush } = currentTools(settings, isNaming)
  const range = isNaming ? NAME_BRUSH_SIZE : BRUSH_SIZE
  const degrees = Math.round((brush.angle * 180) / Math.PI) % 360
  const setSize = (size: number) =>
    update(isNaming ? { name: { ...name, size } } : { brushSizes: { ...brushSizes, [brushKind]: size } })
  const setDegrees = (value: number) => {
    const angle = (value * Math.PI) / 180
    update(isNaming ? { name: { ...name, angle } } : { brushAngle: angle })
  }

  return (
    <div className={styles.stack}>
      <BrushSample stageRef={stageRef} />
      {isNaming ? (
        <p className={styles.note}>名前用の小筆の設定です。大筆とは別に覚えます。</p>
      ) : (
        <ChoiceGroup label="筆の種類" options={KINDS} value={brushKind} onChange={(kind) => update({ brushKind: kind })} />
      )}
      <Slider
        label="筆の太さ"
        value={brush.size}
        onChange={setSize}
        min={range.min}
        max={range.max}
        format={(value) => `${value} mm`}
      />
      <section>
        <h3>筆先の向き</h3>
        <div className={styles.angle}>
          <AngleDial label="筆先の向き" value={degrees} onChange={setDegrees} format={directionOf} />
          <div className={styles.fill}>
            <ChoiceGroup label={directionOf(degrees)} options={ANGLES} value={String(degrees)} onChange={(value) => setDegrees(Number(value))} />
          </div>
        </div>
      </section>
      <SwitchRow
        label="ペンの傾きを使う"
        detail={
          capabilities.penAngles
            ? '傾きに対応したペンで、倒した向きに筆先も向きます。上の向きは、傾きが取れないときに使います'
            : 'このブラウザでは傾きを読み取れません。上で決めた向きで書きます'
        }
        checked={useTilt && capabilities.penAngles}
        disabled={!capabilities.penAngles}
        onChange={(value) => update({ useTilt: value })}
      />
      <Slider
        label="力の入りやすさ"
        value={pressureSensitivity}
        onChange={(value) => update({ pressureSensitivity: value })}
        min={0}
        max={100}
        step={5}
        format={(value) => (value < 50 ? `強めの力で太く(${value})` : value > 50 ? `軽い力で太く(${value})` : '標準')}
      />
      <div>
        <Button variant="outlined" size="m" onClick={() => setIsGuideOpen(true)}>自分の力に合わせる</Button>
      </div>
      <PressureGuide open={isGuideOpen} onOpenChange={setIsGuideOpen} />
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
