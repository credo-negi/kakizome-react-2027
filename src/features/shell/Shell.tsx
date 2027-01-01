import { useEffect, useEffectEvent, useRef, useState, type ComponentType, type RefObject } from 'react'
import { useArtwork } from '../../state/artwork'
import { useMode } from '../../state/mode'
import { BottomSheet, FAB, FloatingToolbar, Icon, SideSheet, ToolbarButton } from '../../ui'
import { SealToolbar } from '../seal/SealToolbar'
import { ShareScreen } from '../share/ShareScreen'
import type { PaperStage } from '../stage/PaperStage'
import { Stage } from '../stage/Stage'
import { PANELS, type PanelId } from './panelInfo'
import { PanelContent } from './panels'
import styles from './Shell.module.scss'
import { UpdateNotice } from './UpdateNotice'
import { useMediaQuery } from './useMediaQuery'

const TOOLS: PanelId[] = ['brush', 'ink', 'paper']
/** 広い画面、または横向きのスマホ。Shell.module.scss の条件と揃える */
const SIDE_LAYOUT = '(min-width: 840px), (orientation: landscape) and (max-height: 480px)'

export type ShellProps = {
  /** 書き味の調整画面(?tune)を重ねるため */
  Overlay?: ComponentType<{ stageRef: RefObject<PaperStage | null> }>
}

export function Shell({ Overlay }: ShellProps) {
  const isSide = useMediaQuery(SIDE_LAYOUT)
  const [isOpen, setIsOpen] = useState(false)
  // 閉じる動きの間も中身を残すため、開閉とは別に持つ
  const [panel, setPanel] = useState<PanelId>('brush')
  const [isSharing, setIsSharing] = useState(false)
  const shell = useRef<HTMLDivElement>(null)
  const stage = useRef<PaperStage>(null)
  const canUndo = useArtwork((state) => state.past.length > 0)
  const canRedo = useArtwork((state) => state.undone.length > 0)
  const sealId = useMode((state) => state.sealId)
  /** 紙の変化は見えない人に伝わらないため、取り消しの結果を読み上げる */
  const [announcement, setAnnouncement] = useState({ id: 0, text: '' })
  // 同じ文が続いても読み上げられるよう、毎回ちがう要素にする
  const announce = (text: string) => setAnnouncement(({ id }) => ({ id: id + 1, text }))

  function undo() {
    const step = useArtwork.getState().undo()
    announce(step?.kind === 'seals' ? '印を前の状態に戻しました' : `1 画戻しました。残り ${useArtwork.getState().strokes.length} 画`)
  }

  function redo() {
    const step = useArtwork.getState().redo()
    announce(step?.kind === 'seals' ? '印をやり直しました' : `やり直しました。全部で ${useArtwork.getState().strokes.length} 画`)
  }

  const handleShortcut = useEffectEvent((isRedo: boolean) => {
    // 書いている途中と、画像を作っている間は戻さない
    if (isSharing || shell.current?.hasAttribute('data-writing')) return
    if (isRedo && canRedo) redo()
    else if (!isRedo && canUndo) undo()
  })

  useEffect(() => {
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return
      event.preventDefault()
      handleShortcut(event.shiftKey)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  function toggle(next: PanelId) {
    setIsOpen(!(isOpen && panel === next))
    setPanel(next)
  }

  function renderTool(id: PanelId) {
    // お手本と落款は「その他」の中にある
    const active = isOpen && (panel === id || (id === 'more' && (panel === 'tehon' || panel === 'seal')))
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
      <p role="status" className={styles.visuallyHidden}><span key={announcement.id}>{announcement.text}</span></p>
      <div className={styles.stage}>
        <Stage stageRef={stage} onWritingChange={setWriting} />
      </div>

      <div className={styles.toolbar}>
        {sealId !== null && (
          <SealToolbar id={sealId} orientation={isSide ? 'vertical' : 'horizontal'} onUndo={undo} onAnnounce={announce} />
        )}
        {sealId === null && <FloatingToolbar aria-label="道具" orientation={isSide ? 'vertical' : 'horizontal'}>
          {TOOLS.map(renderTool)}
          <ToolbarButton icon="undo" label="戻す" disabled={!canUndo} onClick={undo} />
          <ToolbarButton icon="redo" label="やり直す" disabled={!canRedo} onClick={redo} />
          {renderTool('more')}
        </FloatingToolbar>}
        {sealId === null && <div className={styles.fab}>
          {/* Safari は、tabIndex の無いボタンを押してもフォーカスせず、閉じた後に戻る先が無くなる */}
          <FAB aria-label="画像で保存・共有" color="primary" tabIndex={0} onClick={() => setIsSharing(true)}>
            <Icon name="share" />
          </FAB>
        </div>}
      </div>

      <div className={styles.notice}>
        <UpdateNotice />
      </div>

      {isSide ? (
        <SideSheet variant="standard" width={320} open={isOpen} onOpenChange={setIsOpen}>
          <SideSheet.Header>{PANELS[panel].title}</SideSheet.Header>
          <SideSheet.Main>
            <PanelContent panel={panel} stageRef={stage} onPanelChange={setPanel} onClose={() => setIsOpen(false)} />
          </SideSheet.Main>
        </SideSheet>
      ) : (
        <BottomSheet open={isOpen} onOpenChange={setIsOpen} initialHeightRatio={0.5} showExpandButton showCloseButton>
          <BottomSheet.Title>{PANELS[panel].title}</BottomSheet.Title>
          <BottomSheet.Main>
            <PanelContent panel={panel} stageRef={stage} onPanelChange={setPanel} onClose={() => setIsOpen(false)} />
          </BottomSheet.Main>
        </BottomSheet>
      )}
      {isSharing && <ShareScreen stageRef={stage} onClose={() => setIsSharing(false)} />}
      {Overlay && <Overlay stageRef={stage} />}
    </div>
  )
}
