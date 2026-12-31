import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { WebGLUnavailableError } from '../../engine/render/gl'
import { paperSize } from '../../paper/sizes'
import { guideLines } from '../../paper/underlay'
import { usePaper } from '../../state/paper'
import { useSettings } from '../../state/settings'
import { Icon, IconButton } from '../../ui'
import { PaperStage } from './PaperStage'
import styles from './Stage.module.scss'

export type StageProps = {
  /** 質感の見本など、紙を描く機能を他の画面から使うための参照 */
  stageRef: RefObject<PaperStage | null>
}

export function Stage({ stageRef }: StageProps) {
  const element = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [isFit, setIsFit] = useState(true)
  const [isUnavailable, setIsUnavailable] = useState(false)

  useEffect(() => {
    let stage: PaperStage
    try {
      stage = new PaperStage(element.current!, canvas.current!, { onFitChange: setIsFit })
    } catch (error) {
      if (!(error instanceof WebGLUnavailableError)) throw error
      // oxlint-disable-next-line react/set-state-in-effect -- canvas を作るまで、使えるかどうか分からない
      setIsUnavailable(true)
      return
    }
    stageRef.current = stage

    // 紙や下敷きの変更は、React を経由せずに直接伝える
    const applyPaper = () => {
      const { id, landscape, texture, textureStrength, seed } = usePaper.getState()
      stage.setSurface({ size: paperSize(id, landscape), texture, textureStrength, seed })
    }
    const applyGuides = () => {
      const { id, landscape } = usePaper.getState()
      stage.setGuides(guideLines(paperSize(id, landscape), useSettings.getState().underlay))
    }
    const applyAll = () => {
      applyPaper()
      applyGuides()
    }
    applyAll()
    const cleanups = [usePaper.subscribe(applyAll), useSettings.subscribe(applyGuides)]
    return () => {
      for (const cleanup of cleanups) cleanup()
      stage.dispose()
      stageRef.current = null
    }
  }, [stageRef])

  function handleKeyDown(event: KeyboardEvent) {
    const stage = stageRef.current
    if (!stage || event.ctrlKey || event.metaKey || event.altKey) return
    const action = {
      '+': () => stage.zoom(1.25),
      '=': () => stage.zoom(1.25),
      '-': () => stage.zoom(0.8),
      '0': () => stage.fit(),
      ArrowLeft: () => stage.pan(60, 0),
      ArrowRight: () => stage.pan(-60, 0),
      ArrowUp: () => stage.pan(0, 60),
      ArrowDown: () => stage.pan(0, -60),
    }[event.key]
    if (!action) return
    event.preventDefault()
    action()
  }

  return (
    <main className={styles.root}>
      {/* 紙は絵なので読み上げられない。キーで動かせることだけを伝える */}
      <div
        ref={element}
        className={styles.stage}
        data-testid="stage"
        role="group"
        tabIndex={0}
        aria-label="紙。プラスとマイナスのキーで拡大と縮小、矢印キーで移動、0 で全体を表示"
        onKeyDown={handleKeyDown}
      >
        <canvas ref={canvas} className={styles.canvas} />
      </div>
      {isUnavailable && (
        <p role="alert" className={styles.unavailable}>
          この端末では紙を表示できません。ブラウザを最新にするか、設定で「ハードウェア アクセラレーション」を有効にしてください。
        </p>
      )}
      {!isFit && (
        <div className={styles.fit}>
          <IconButton
            variant="filledTonal"
            color="secondary"
            size="m"
            aria-label="全体を表示"
            onClick={() => stageRef.current?.fit()}
          >
            <Icon name="fit_screen" />
          </IconButton>
        </div>
      )}
    </main>
  )
}
