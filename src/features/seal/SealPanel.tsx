import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Seal } from '../../engine/types'
import { sealPlace } from '../../paper/signature'
import { paperSize } from '../../paper/sizes'
import { createId, createSeed } from '../../platform'
import { useArtwork } from '../../state/artwork'
import { useMode } from '../../state/mode'
import { usePaper } from '../../state/paper'
import { useSettings } from '../../state/settings'
import { MAX_SEAL_TEXT } from '../../state/settingsSchema'
import { Button, ChoiceGroup, Icon, TextField } from '../../ui'
import panelStyles from '../shell/panels.module.scss'
import type { PaperStage } from '../stage/PaperStage'
import { requestBrushFont } from '../tehon/brushFont'
import { fontFamily } from '../tehon/fonts'
import { makeSealMask } from './sealMask'
import styles from './SealPanel.module.scss'

const SHAPES: { value: Seal['shape']; label: string }[] = [
  { value: 'square', label: '角印' },
  { value: 'round', label: '丸印' },
]
const STYLES: { value: Seal['style']; label: string }[] = [
  { value: 'white', label: '白文(字が白)' },
  { value: 'red', label: '朱文(字が朱)' },
]
const PREVIEW_PIXELS = 240

type Face = Pick<Seal, 'text' | 'shape' | 'style' | 'mask' | 'seed'>

/** 落款の印を作って押す */
export function SealPanel({ stageRef, onClose }: { stageRef: RefObject<PaperStage | null>; onClose: () => void }) {
  const { seal: design, update } = useSettings()
  const seals = useArtwork((state) => state.seals)
  const [face, setFace] = useState<Face | null>(null)
  const [message, setMessage] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  // 欠け方は、画面を開くたびに変わる
  const [seed] = useState(createSeed)
  const { shape, style } = design
  const text = design.text.replace(/\s/gu, '')

  useEffect(() => {
    if (!text) return
    let isCurrent = true
    void requestBrushFont(text).then(({ status, missing }) => {
      if (!isCurrent) return
      setFace({ text, shape, style, seed, mask: makeSealMask(text, shape, fontFamily('brush')) })
      setMessage(
        status === 'failed' ? '毛筆の書体を読み込めず、端末の書体で作っています。'
        : missing ? `「${missing}」は毛筆の書体に無いため、端末の書体で作っています。`
        : '',
      )
    })
    return () => {
      isCurrent = false
    }
  }, [text, shape, style, seed])

  const isReady = face !== null && face.text === text && face.shape === shape && face.style === style
  useEffect(() => {
    if (!face) return
    const image = stageRef.current?.renderSeal({ ...face, id: '', x: 0, y: 0, size: 20, angle: 0 }, PREVIEW_PIXELS)
    if (image) canvas.current?.getContext('2d')?.putImageData(image, 0, 0)
  }, [face, stageRef])

  function stamp() {
    const { id: paperId, landscape } = usePaper.getState()
    const id = createId()
    useArtwork.getState().setSeals([...seals, { ...face!, ...sealPlace(paperSize(paperId, landscape), seals), id, angle: 0 }])
    useMode.getState().editSeal(id)
    onClose()
  }

  return (
    <div className={panelStyles.stack}>
      {seals.length > 0 && (
        <div>
          <Button
            variant="outlined"
            size="m"
            onClick={() => {
              useMode.getState().editSeal(seals.at(-1)!.id)
              onClose()
            }}
          >
            押した印を直す
          </Button>
        </div>
      )}
      <TextField
        label="印にする字"
        supportingText={`名前や雅号など、${MAX_SEAL_TEXT} 字まで`}
        value={design.text}
        onChange={(event) => update({ seal: { ...design, text: [...event.target.value].slice(0, MAX_SEAL_TEXT).join('') } })}
      />
      <ChoiceGroup label="字の彫り方" options={STYLES} value={style} onChange={(value) => update({ seal: { ...design, style: value } })} />
      <ChoiceGroup label="形" options={SHAPES} value={shape} onChange={(value) => update({ seal: { ...design, shape: value } })} />
      {text && (
        <canvas
          ref={canvas}
          className={styles.preview}
          width={PREVIEW_PIXELS}
          height={PREVIEW_PIXELS}
          role="img"
          aria-label={`「${text}」の印の見本`}
          aria-busy={!isReady}
        />
      )}
      <p role="status" className={`${panelStyles.note} ${styles.message}`}>{text && message}</p>
      <div>
        <Button size="m" disabled={!text || !isReady} icon={<Icon name="approval" />} onClick={stamp}>
          紙に押す
        </Button>
      </div>
    </div>
  )
}
