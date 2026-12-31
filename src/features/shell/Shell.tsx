import { useRef, useState } from 'react'
import { BottomSheet, FloatingToolbar, SideSheet, ToolbarButton } from '../../ui'
import type { PaperStage } from '../stage/PaperStage'
import { Stage } from '../stage/Stage'
import { PANELS, type PanelId } from './panelInfo'
import { PanelContent } from './panels'
import styles from './Shell.module.scss'
import { useMediaQuery } from './useMediaQuery'

const TOOLS: PanelId[] = ['brush', 'ink', 'paper']
/** 広い画面、または横向きのスマホ。Shell.module.scss の条件と揃える */
const SIDE_LAYOUT = '(min-width: 840px), (orientation: landscape) and (max-height: 480px)'

export function Shell() {
  const isSide = useMediaQuery(SIDE_LAYOUT)
  const [isOpen, setIsOpen] = useState(false)
  // 閉じる動きの間も中身を残すため、開閉とは別に持つ
  const [panel, setPanel] = useState<PanelId>('brush')
  const shell = useRef<HTMLDivElement>(null)
  const stage = useRef<PaperStage>(null)

  function toggle(next: PanelId) {
    setIsOpen(!(isOpen && panel === next))
    setPanel(next)
  }

  function renderTool(id: PanelId) {
    const active = isOpen && panel === id
    return (
      <ToolbarButton
        key={id}
        icon={PANELS[id].icon}
        label={PANELS[id].label}
        active={active}
        aria-expanded={active}
        onClick={() => toggle(id)}
      />
    )
  }

  // 書いている間の見た目は、React を描き直さずに属性だけで切り替える
  function setWriting(isWriting: boolean) {
    shell.current?.toggleAttribute('data-writing', isWriting)
  }

  return (
    <div ref={shell} className={styles.shell}>
      <h1 className={styles.visuallyHidden}>書き初め</h1>
      <div
        className={styles.stage}
        onPointerDown={() => setWriting(true)}
        onPointerUp={() => setWriting(false)}
        onPointerCancel={() => setWriting(false)}
      >
        <Stage stageRef={stage} />
      </div>

      <div className={styles.toolbar}>
        <FloatingToolbar aria-label="道具" orientation={isSide ? 'vertical' : 'horizontal'}>
          {TOOLS.map(renderTool)}
          <ToolbarButton icon="undo" label="戻す" disabled />
          <ToolbarButton icon="redo" label="やり直す" disabled />
          {renderTool('more')}
        </FloatingToolbar>
      </div>

      {isSide ? (
        <SideSheet variant="standard" width={320} open={isOpen} onOpenChange={setIsOpen}>
          <SideSheet.Header>{PANELS[panel].title}</SideSheet.Header>
          <SideSheet.Main>
            <PanelContent panel={panel} stageRef={stage} />
          </SideSheet.Main>
        </SideSheet>
      ) : (
        <BottomSheet open={isOpen} onOpenChange={setIsOpen} initialHeightRatio={0.5} showExpandButton showCloseButton>
          <BottomSheet.Title>{PANELS[panel].title}</BottomSheet.Title>
          <BottomSheet.Main>
            <PanelContent panel={panel} stageRef={stage} />
          </BottomSheet.Main>
        </BottomSheet>
      )}
    </div>
  )
}
