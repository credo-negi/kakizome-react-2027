import type { RefObject } from 'react'
import { useTehon, type TehonView } from '../../state/tehon'
import { Icon, IconButton } from '../../ui'
import type { PaperStage, Playback } from '../stage/PaperStage'
import styles from './TehonControls.module.scss'

const SPEED: Record<TehonView['speed'], number> = { slow: 0.5, normal: 1, fast: 2 }

type TehonControlsProps = { stageRef: RefObject<PaperStage | null>; playback: Playback | null }

/** 紙の脇に出す、お手本の操作。なぞりながら使うので、シートを開かずに押せるようにする */
export function TehonControls({ stageRef, playback }: TehonControlsProps) {
  const isShown = useTehon((state) => state.view.isShown)
  const canPlay = useTehon((state) => state.source?.kind === 'strokes')
  const { updateView } = useTehon.getState()
  const play = (mode: 'all' | 'step') => stageRef.current?.playTehon(mode, SPEED[useTehon.getState().view.speed])
  return (
    <div className={styles.root} role="group" aria-label="お手本">
      <IconButton
        variant="filledTonal"
        color="secondary"
        size="m"
        aria-label={isShown ? 'お手本を隠す' : 'お手本を見せる'}
        onClick={() => updateView({ isShown: !isShown })}
      >
        <Icon name={isShown ? 'visibility' : 'visibility_off'} />
      </IconButton>
      {canPlay && isShown && (
        <>
          <IconButton
            variant="filledTonal"
            color="secondary"
            size="m"
            aria-label={playback ? '筆順の再生をやめる' : '筆順を再生する'}
            onClick={() => (playback ? stageRef.current?.stopTehon() : play('all'))}
          >
            <Icon name={playback ? 'stop' : 'play_arrow'} />
          </IconButton>
          <IconButton
            variant="filledTonal"
            color="secondary"
            size="m"
            aria-label="次の 1 画を見る"
            disabled={playback?.isPlaying ?? false}
            onClick={() => play('step')}
          >
            <Icon name="skip_next" />
          </IconButton>
          <p className={styles.count} role="status">{playback && `${playback.done} / ${playback.total} 画`}</p>
        </>
      )}
    </div>
  )
}
