import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { WebGLUnavailableError } from '../../engine/render/gl'
import { paperSize } from '../../paper/sizes'
import { guideLines } from '../../paper/underlay'
import { createId } from '../../platform'
import { useArtwork } from '../../state/artwork'
import { useAutosave } from '../../state/autosave'
import { usePaper } from '../../state/paper'
import { useTehon } from '../../state/tehon'
import { gammaOf } from '../../input/StrokeRecorder'
import { currentBrush, useSettings } from '../../state/settings'
import { Button, Icon, IconButton } from '../../ui'
import { connectTehon } from '../tehon/connectTehon'
import { TehonControls } from '../tehon/TehonControls'
import { PaperStage, type Playback } from './PaperStage'
import styles from './Stage.module.scss'

export type StageProps = {
  /** 質感の見本など、紙を描く機能を他の画面から使うための参照 */
  stageRef: RefObject<PaperStage | null>
  /** 書き始めと書き終わり。state を変えず、属性などで見た目だけを変えること */
  onWritingChange: (isWriting: boolean) => void
}

export function Stage({ stageRef, onWritingChange }: StageProps) {
  const handleWritingChange = useEffectEvent(onWritingChange)
  const element = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [isFit, setIsFit] = useState(true)
  const isManualInk = useSettings((state) => state.manualInk)
  const load = useArtwork((state) => state.load)
  const [isUnavailable, setIsUnavailable] = useState(false)
  const [isLost, setIsLost] = useState(false)
  const [playback, setPlayback] = useState<Playback | null>(null)
  const hasTehon = useTehon((state) => state.source !== null)
  const isSaved = useAutosave((state) => state.isWorking)

  useEffect(() => {
    let stage: PaperStage
    try {
      stage = new PaperStage(element.current!, canvas.current!, {
        onFitChange: setIsFit,
        onLostChange: setIsLost,
        onPlaybackChange: setPlayback,
        onWritingChange: (isWriting) => handleWritingChange(isWriting),
        onStroke: (stroke) => useArtwork.getState().add({ ...stroke, id: createId(), layer: 'main' }),
        tools: () => {
          const settings = useSettings.getState()
          return {
            brush: currentBrush(settings),
            ink: { ...settings.ink, load: useArtwork.getState().load },
            gamma: gammaOf(settings.pressureSensitivity),
            calibrationOf: (type) => (type === 'pen' || type === 'touch' ? settings.calibration[type] : null),
            useTilt: settings.useTilt,
            fingerOffset: settings.fingerOffset,
            fingerWithPen: settings.fingerWithPen,
          }
        },
      })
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
    const applyStrokes = () => stage.setStrokes(useArtwork.getState().strokes)
    applyAll()
    applyStrokes()
    const cleanups = [useArtwork.subscribe(applyStrokes), usePaper.subscribe(applyAll), useSettings.subscribe(applyGuides), connectTehon(stage)]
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
        data-has-tehon={hasTehon || undefined}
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
      {isLost && (
        <div role="alert" className={styles.unavailable}>
          <p>
            紙を表示できなくなりました。
            {isSaved
              ? '書いた字は残っています。'
              : '書いた字はこの端末に残せていないため、開き直すと消えます。少し待つと、元に戻ることがあります。'}
          </p>
          <Button onClick={() => location.reload()}>開き直す</Button>
        </div>
      )}
      {isManualInk && (
        <div className={styles.ink}>
          <Button
            variant="filledTonal"
            color="secondary"
            aria-label={`墨をつける。残り ${Math.round(load * 100)}%`}
            icon={<Icon name="water_drop" size={20} filled={load > 0.3} />}
            disabled={load >= 1}
            onClick={() => useArtwork.getState().reload()}
          >
            {`${Math.round(load * 100)}%`}
          </Button>
        </div>
      )}
      {hasTehon && <TehonControls stageRef={stageRef} playback={playback} />}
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
