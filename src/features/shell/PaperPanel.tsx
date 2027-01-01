import { useEffect, useRef, useState, type RefObject } from 'react'
import type { PaperTextureId } from '../../engine/types'
import { PAPERS, paperSize } from '../../paper/sizes'
import { MAX_COLUMNS, rowRange, type Underlay } from '../../paper/underlay'
import { createSeed } from '../../platform'
import { useArtwork } from '../../state/artwork'
import { usePaper, type Paper } from '../../state/paper'
import { useSettings } from '../../state/settings'
import { Button, CardChoice, ChoiceGroup, Dialog, Icon, Slider } from '../../ui'
import type { PaperStage } from '../stage/PaperStage'
import styles from './panels.module.scss'

const TEXTURES: { value: PaperTextureId; label: string; detail: string }[] = [
  { value: 'hanshi', label: '半紙', detail: '細かな繊維' },
  { value: 'gasen', label: '画仙紙', detail: '柔らかなむら' },
  { value: 'torinoko', label: '鳥の子', detail: 'なめらか' },
  { value: 'unryu', label: '雲龍紙', detail: '長い繊維' },
  { value: 'plain', label: '無地', detail: '質感なし' },
]

const UNDERLAYS: { value: Underlay['kind']; label: string }[] = [
  { value: 'none', label: 'なし' },
  { value: 'center', label: '中心線' },
  { value: 'grid', label: 'マス目' },
  { value: 'rules', label: '縦罫' },
]

const COLUMNS = Array.from({ length: MAX_COLUMNS }, (_, i) => ({ value: String(i + 1), label: `${i + 1} 列` }))

export function PaperPanel({ stageRef }: { stageRef: RefObject<PaperStage | null> }) {
  const paper = usePaper()
  const underlay = useSettings((state) => state.underlay)
  const updateSettings = useSettings((state) => state.update)
  const updateUnderlay = (changes: Partial<Underlay>) => updateSettings({ underlay: { ...underlay, ...changes } })
  const size = paperSize(paper.id, paper.landscape)
  const rows = rowRange(size, underlay.columns)
  const hasStrokes = useArtwork((state) => state.strokes.length + state.seals.length > 0)
  /** 書いた字を消してよいか、確かめている変更 */
  const [pending, setPending] = useState<Partial<Paper> | null>(null)
  const [isAsking, setIsAsking] = useState(false)

  /** 字が消える変更は、確かめてから行う */
  function changeSheet(changes: Partial<Paper>) {
    if (hasStrokes) {
      setPending(changes)
      setIsAsking(true)
    } else {
      paper.update(changes)
    }
  }

  function confirmChange() {
    useArtwork.getState().clear()
    if (pending) paper.update(pending)
    setIsAsking(false)
  }

  return (
    <div className={styles.stack}>
      <div>
        <Button
          variant="filledTonal"
          color="secondary"
          size="m"
          disabled={!hasStrokes}
          icon={<Icon name="description" />}
          onClick={() => changeSheet({ seed: createSeed() })}
        >
          新しい紙にする
        </Button>
      </div>
      <Dialog open={isAsking} onOpenChange={setIsAsking} alert>
        <Dialog.Headline>書いた字を消しますか?</Dialog.Headline>
        <Dialog.SupportingText>新しい紙に替えると、今の字は消えて元に戻せません。残したいときは、先に「共有」から画像で保存してください。</Dialog.SupportingText>
        <Dialog.Actions>
          <Button variant="text" onClick={() => setIsAsking(false)}>やめる</Button>
          <Button variant="text" color="error" onClick={confirmChange}>消して替える</Button>
        </Dialog.Actions>
      </Dialog>
      <CardChoice
        label="大きさ"
        options={PAPERS.map(({ id, name, width, height }) => ({
          value: id,
          label: name,
          detail: `約 ${width}×${height}`,
          preview: <PaperShape width={width} height={height} />,
        }))}
        value={paper.id}
        onChange={(id) => changeSheet({ id })}
      />
      <p className={styles.note}>単位は mm です。学校や展覧会の決まりがあるときは、そちらに合わせてください。</p>
      <ChoiceGroup
        label="向き"
        options={[{ value: 'portrait', label: '縦' }, { value: 'landscape', label: '横' }]}
        value={paper.landscape ? 'landscape' : 'portrait'}
        onChange={(value) => changeSheet({ landscape: value === 'landscape' })}
      />
      <ChoiceGroup
        label="下敷き"
        options={UNDERLAYS}
        value={underlay.kind}
        onChange={(kind) => updateUnderlay({ kind })}
      />
      {underlay.kind === 'grid' && (
        <>
          <ChoiceGroup
            label="列の数"
            options={COLUMNS}
            value={String(underlay.columns)}
            onChange={(value) => updateUnderlay({ columns: Number(value), rows: rowRange(size, Number(value)).best })}
          />
          <Slider
            label="1 列の字数"
            value={Math.min(rows.max, Math.max(rows.min, underlay.rows))}
            onChange={(value) => updateUnderlay({ rows: value })}
            min={rows.min}
            max={rows.max}
            format={(value) => `${value} 字`}
          />
        </>
      )}
      {underlay.kind === 'rules' && (
        <Slider
          label="行の数"
          value={underlay.rules}
          onChange={(rules) => updateUnderlay({ rules })}
          min={2}
          max={12}
          format={(value) => `${value} 行`}
        />
      )}
      <CardChoice
        label="和紙の種類"
        options={TEXTURES.map((texture) => ({
          ...texture,
          preview: <TextureSwatch texture={texture.value} strength={paper.textureStrength} seed={paper.seed} stageRef={stageRef} />,
        }))}
        value={paper.texture}
        onChange={(texture) => paper.update({ texture })}
      />
      <Slider
        label="質感の強さ"
        value={Math.round(paper.textureStrength * 100)}
        onChange={(value) => paper.update({ textureStrength: value / 100 })}
        min={0}
        max={100}
        step={5}
        disabled={paper.texture === 'plain'}
        format={(value) => `${value}%`}
      />
    </div>
  )
}

/** 紙どうしの大きさの違いが分かる形。いちばん長い紙を枠の高さに合わせる */
function PaperShape({ width, height }: { width: number; height: number }) {
  const scale = 64 / Math.max(...PAPERS.map((paper) => paper.height))
  return <span className={styles.shape} style={{ width: width * scale, height: height * scale }} />
}

type TextureSwatchProps = {
  texture: PaperTextureId
  strength: number
  seed: number
  stageRef: RefObject<PaperStage | null>
}

/** 本物の紙と同じ計算で描いた見本。約 6cm 四方を写す */
function TextureSwatch({ texture, strength, seed, stageRef }: TextureSwatchProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const image = stageRef.current?.renderSwatch({ texture, textureStrength: strength, seed }, 160, 2.5)
    if (image) canvas.current?.getContext('2d')?.putImageData(image, 0, 0)
  }, [texture, strength, seed, stageRef])
  return <canvas ref={canvas} className={styles.swatch} width={160} height={160} />
}
