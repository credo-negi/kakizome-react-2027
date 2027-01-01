import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { WebGLUnavailableError } from '../../engine/render/gl'
import { paperSize } from '../../paper/sizes'
import { guideLines } from '../../paper/underlay'
import { createId } from '../../platform'
import { nameLoad, useArtwork } from '../../state/artwork'
import { useAutosave } from '../../state/autosave'
import { useMode } from '../../state/mode'
import { usePaper } from '../../state/paper'
import { useTehon } from '../../state/tehon'
import { gammaOf } from '../../input/StrokeRecorder'
import { currentTools, useSettings } from '../../state/settings'
import { Button, Icon, IconButton } from '../../ui'
import { connectTehon } from '../tehon/connectTehon'
import { TehonControls } from '../tehon/TehonControls'
import { connectMode } from './connectMode'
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
  const sealFrame = useRef<HTMLDivElement>(null)
  const isNaming = useMode((state) => state.isNaming)
  const isSealing = useMode((state) => state.sealId !== null)
  const isSaved = useAutosave((state) => state.isWorking)

  useEffect(() => {
    let stage: PaperStage
    try {
      stage = new PaperStage(element.current!, canvas.current!, {
        onFitChange: setIsFit,
        onLostChange: setIsLost,
        onPlaybackChange: setPlayback,
        onWritingChange: (isWriting) => handleWritingChange(isWriting),
        onStroke: (stroke) =>
          useArtwork.getState().add({ ...stroke, id: createId(), layer: useMode.getState().isNaming ? 'name' : 'main' }),
        onSealSelect: (id) => useMode.getState().editSeal(id),
        onSealMove: (id, { x, y }) => useArtwork.getState().updateSeal(id, { x, y }),
        tools: () => {
          const settings = useSettings.getState()
          const { isNaming } = useMode.getState()
          const { strokes, load } = useArtwork.getState()
          const { brush, ink } = currentTools(settings, isNaming)
          return {
            brush,
            ink: { ...ink, load: isNaming ? nameLoad(strokes) : load },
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
    stage.sealFrame = sealFrame.current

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
    const cleanups = [useArtwork.subscribe(applyStrokes), usePaper.subscribe(applyAll), useSettings.subscribe(applyGuides), connectTehon(stage), connectMode(stage)]
    return () => {
      for (const cleanup of cleanups) cleanup()
      stage.dispose()
      stageRef.current = null
    }
  }, [stageRef])

  function handleKeyDown(event: KeyboardEvent) {
    const stage = stageRef.current
    if (!stage || event.ctrlKey || event.metaKey || event.altKey) return
    const { sealId } = useMode.getState()
    const seal = useArtwork.getState().seals.find(({ id }) => id === sealId)
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (seal && move) {
      event.preventDefault()
      const { id, landscape } = usePaper.getState()
      const { width, height } = paperSize(id, landscape)
      const step = event.shiftKey ? 10 : 1
      const x = Math.min(width, Math.max(0, seal.x + move[0]! * step))
      const y = Math.min(height, Math.max(0, seal.y + move[1]! * step))
      useArtwork.getState().updateSeal(seal.id, { x, y }, `${seal.id}:move`)
      return
    }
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
        aria-label={`紙。プラスとマイナスのキーで拡大と縮小、矢印キーで${isSealing ? '印を' : ''}移動、0 で全体を表示`}
        onKeyDown={handleKeyDown}
      >
        <canvas ref={canvas} className={styles.canvas} />
        <div ref={sealFrame} className={styles.sealFrame} hidden />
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
      {isSealing && <p className={styles.hint}>印を引いて動かせます</p>}
      {isManualInk && !isNaming && !isSealing && (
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
      {hasTehon && !isSealing && <TehonControls stageRef={stageRef} playback={playback} />}
      <div className={styles.corner}>
        {!isSealing && (
          <Button
            variant={isNaming ? 'filled' : 'filledTonal'}
            color={isNaming ? 'primary' : 'secondary'}
            size="m"
            aria-label={isNaming ? '名前を書き終える' : '小筆で名前を書く'}
            icon={<Icon name={isNaming ? 'check' : 'signature'} />}
            onClick={() => useMode.getState().setNaming(!isNaming)}
          >
            {isNaming ? '終える' : '名前'}
          </Button>
        )}
        {!isFit && (
          <IconButton
            variant="filledTonal"
            color="secondary"
            size="m"
            aria-label="全体を表示"
            onClick={() => stageRef.current?.fit()}
          >
            <Icon name="fit_screen" />
          </IconButton>
        )}
      </div>
    </main>
  )
}
