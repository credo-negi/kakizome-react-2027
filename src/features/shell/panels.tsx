import type { RefObject } from 'react'
import { useSettings, type ColorSchemeSetting } from '../../state/settings'
import { Button, ChoiceGroup } from '../../ui'
import type { PaperStage } from '../stage/PaperStage'
import { BrushPanel } from './BrushPanel'
import { PANELS, type PanelId } from './panelInfo'
import { PaperPanel } from './PaperPanel'
import styles from './panels.module.scss'

type PanelContentProps = { panel: PanelId; stageRef: RefObject<PaperStage | null> }

export function PanelContent({ panel, stageRef }: PanelContentProps) {
  if (panel === 'paper') return <PaperPanel stageRef={stageRef} />
  if (panel === 'brush') return <BrushPanel />
  if (panel === 'more') return <MorePanel />
  return <p className={styles.note}>{PANELS[panel].title}の設定は、まだ準備中です。</p>
}

const SCHEMES: { value: ColorSchemeSetting; label: string }[] = [
  { value: 'system', label: '自動' },
  { value: 'light', label: '明るい' },
  { value: 'dark', label: '暗い' },
]

function MorePanel() {
  const colorScheme = useSettings((state) => state.colorScheme)
  const update = useSettings((state) => state.update)
  return (
    <div className={styles.stack}>
      <ChoiceGroup
        label="画面の明るさ"
        options={SCHEMES}
        value={colorScheme}
        onChange={(value) => update({ colorScheme: value })}
      />
      <section>
        <h3>困ったとき</h3>
        <Button variant="outlined" href="?debug">
          この端末でできることを調べる
        </Button>
      </section>
    </div>
  )
}
