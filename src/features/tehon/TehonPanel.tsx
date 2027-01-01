import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ENGINE_VERSION } from '../../engine/version'
import type { Paper } from '../../paper/paper'
import { PAPERS, paperSize } from '../../paper/sizes'
import { createId, createSeed } from '../../platform'
import { useArtwork } from '../../state/artwork'
import { usePaper } from '../../state/paper'
import { useSettings } from '../../state/settings'
import { useTehon, type FontStyle, type SavedTehon, type TehonSource, type TehonView } from '../../state/tehon'
import { addTehon, deleteTehon, listTehons } from '../../storage/tehons'
import { FONT_STYLES, MAX_TEXT } from '../../storage/tehonSchema'
import { Button, CardChoice, ChoiceGroup, Dialog, Icon, Slider, TextField } from '../../ui'
import panelStyles from '../shell/panels.module.scss'
import { SwitchRow } from '../shell/SwitchRow'
import type { PaperStage } from '../stage/PaperStage'
import { useBrushFont } from './brushFont'
import { findFont, FONT_LABELS } from './fonts'
import { readImage } from './tehonContent'
import styles from './TehonPanel.module.scss'

const SPEED_OPTIONS: { value: TehonView['speed']; label: string }[] = [
  { value: 'slow', label: 'ゆっくり' },
  { value: 'normal', label: 'ふつう' },
  { value: 'fast', label: '速く' },
]

const percent = (value: number) => `${value}%`

export function TehonPanel({ stageRef }: { stageRef: RefObject<PaperStage | null> }) {
  const source = useTehon((state) => state.source)
  return (
    <div className={panelStyles.stack}>
      {source && <CurrentTehon source={source} />}
      <OwnTehons stageRef={stageRef} />
      <TextTehon />
      <ImageTehon />
    </div>
  )
}

/** 今のお手本の見せ方 */
function CurrentTehon({ source }: { source: TehonSource }) {
  const view = useTehon((state) => state.view)
  const { choose, updateView } = useTehon.getState()
  const slider = (label: string, key: 'opacity' | 'size' | 'dx' | 'dy' | 'gapX' | 'gapY', min: number, max: number, step = 1, format = percent) => (
    <Slider
      label={label}
      value={Math.round(view[key] * 100)}
      onChange={(value) => updateView({ [key]: value / 100 })}
      min={min}
      max={max}
      step={step}
      format={format}
    />
  )
  return (
    <>
      <SwitchRow
        label="お手本を見せる"
        detail="保存・共有する画像には入りません"
        checked={view.isShown}
        onChange={(isShown) => updateView({ isShown })}
      />
      {slider('濃さ', 'opacity', 10, 80, 5)}
      {slider('大きさ', 'size', 30, 200)}
      {slider('左右の位置', 'dx', -60, 60)}
      {slider('上下の位置', 'dy', -60, 60)}
      {source.kind === 'text' && <TextSpacing text={source.text} slider={slider} />}
      {source.kind === 'strokes' && (
        <ChoiceGroup label="筆順を見せる速さ" options={SPEED_OPTIONS} value={view.speed} onChange={(speed) => updateView({ speed })} />
      )}
      <div>
        <Button variant="outlined" icon={<Icon name="close" size={20} />} onClick={() => choose(null)}>お手本をやめる</Button>
      </div>
    </>
  )
}

const fromAuto = (value: number) => (value === 0 ? '自動' : `自動 ${value > 0 ? '+' : '−'} ${Math.abs(value)}%`)

/** 文字の間隔。自動で揃えた間隔を 0 として、広げたり詰めたりする */
function TextSpacing({ text, slider }: {
  text: string
  slider: (label: string, key: 'gapX' | 'gapY', min: number, max: number, step: number, format: typeof fromAuto) => ReactNode
}) {
  const isGrid = useSettings((state) => state.underlay.kind === 'grid')
  const isAuto = useTehon(({ view }) => view.gapX === 0 && view.gapY === 0)
  const lines = text.split('\n').map((line) => [...line.trim()].length).filter((length) => length > 0)
  if (isGrid) return <p className={panelStyles.note}>文字を下敷きのマスに 1 字ずつ入れています。大きさは、それぞれのマスの中心から変わります。間隔を変えるには、「紙」でマス目以外の下敷きを選んでください。</p>
  return (
    <>
      {Math.max(...lines) > 1 && slider('文字の上下の間隔', 'gapY', -30, 100, 5, fromAuto)}
      {lines.length > 1 && slider('列の左右の間隔', 'gapX', -30, 100, 5, fromAuto)}
      {!isAuto && (
        <div>
          <Button variant="text" onClick={() => useTehon.getState().updateView({ gapX: 0, gapY: 0 })}>間隔を自動に戻す</Button>
        </div>
      )}
    </>
  )
}

const dateFormat = new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** 自分の字をお手本にする */
function OwnTehons({ stageRef }: { stageRef: RefObject<PaperStage | null> }) {
  const [saved, setSaved] = useState<readonly SavedTehon[]>([])
  const [message, setMessage] = useState('')
  const [asking, setAsking] = useState<'new-paper' | 'delete' | null>(null)
  const hasStrokes = useArtwork((state) => state.strokes.length > 0)
  const source = useTehon((state) => state.source)
  const { choose } = useTehon.getState()
  const selected = source?.kind === 'strokes' ? source.id : ''
  const isSelectedSaved = saved.some(({ id }) => id === selected)

  useEffect(() => {
    let isCurrent = true
    listTehons().then(
      (tehons) => isCurrent && setSaved(tehons),
      () => isCurrent && setMessage('お手本帳を読めませんでした。'),
    )
    return () => {
      isCurrent = false
    }
  }, [])

  const pick = ({ id, strokes, paper }: SavedTehon) => choose({ kind: 'strokes', id, strokes, paper })

  async function keep() {
    const { id, landscape, texture, textureStrength, seed } = usePaper.getState()
    const paper: Paper = { id, landscape, texture, textureStrength, seed }
    const tehon = { id: createId(), savedAt: Date.now(), engineVersion: ENGINE_VERSION, paper, strokes: useArtwork.getState().strokes }
    try {
      await addTehon(tehon)
    } catch {
      setMessage('この端末に残せませんでした。')
      return
    }
    setMessage('')
    setSaved([tehon, ...saved])
    pick(tehon)
    setAsking('new-paper')
  }

  function startTracing() {
    useArtwork.getState().clear()
    usePaper.getState().update({ seed: createSeed() })
    setAsking(null)
  }

  async function remove() {
    setAsking(null)
    try {
      await deleteTehon(selected)
    } catch {
      setMessage('消せませんでした。')
      return
    }
    setSaved(saved.filter(({ id }) => id !== selected))
    choose(null)
  }

  return (
    <section className={styles.section}>
      <h3>自分の字から</h3>
      <div>
        <Button variant="filledTonal" color="secondary" size="m" disabled={!hasStrokes} icon={<Icon name="brush" />} onClick={() => void keep()}>
          今の字をお手本にする
        </Button>
      </div>
      {saved.length === 0 && <p className={panelStyles.note}>書いた字をお手本帳に残すと、薄く見せてなぞれます。筆順も見られます。</p>}
      {saved.length > 0 && (
        <CardChoice
          label="お手本帳"
          options={saved.map((tehon) => ({
            value: tehon.id,
            label: dateFormat.format(tehon.savedAt),
            detail: `${PAPERS.find(({ id }) => id === tehon.paper.id)!.name} ${tehon.strokes.length} 画`,
            preview: <Thumbnail tehon={tehon} stageRef={stageRef} />,
          }))}
          value={selected}
          onChange={(id) => pick(saved.find((tehon) => tehon.id === id)!)}
        />
      )}
      {isSelectedSaved && (
        <div>
          <Button variant="text" color="error" icon={<Icon name="delete" size={20} />} onClick={() => setAsking('delete')}>
            選んだお手本を消す
          </Button>
        </div>
      )}
      <p role="status" className={panelStyles.note}>{message}</p>
      <Dialog open={asking === 'new-paper'} onOpenChange={() => setAsking(null)}>
        <Dialog.Headline>新しい紙でなぞりますか?</Dialog.Headline>
        <Dialog.SupportingText>お手本帳に残しました。新しい紙に替えると、今の字は薄いお手本だけになります。</Dialog.SupportingText>
        <Dialog.Actions>
          <Button variant="text" onClick={() => setAsking(null)}>このまま書く</Button>
          <Button variant="text" onClick={startTracing}>新しい紙にする</Button>
        </Dialog.Actions>
      </Dialog>
      <Dialog open={asking === 'delete'} onOpenChange={() => setAsking(null)} alert>
        <Dialog.Headline>このお手本を消しますか?</Dialog.Headline>
        <Dialog.SupportingText>お手本帳から消すと、元に戻せません。</Dialog.SupportingText>
        <Dialog.Actions>
          <Button variant="text" onClick={() => setAsking(null)}>やめる</Button>
          <Button variant="text" color="error" onClick={() => void remove()}>消す</Button>
        </Dialog.Actions>
      </Dialog>
    </section>
  )
}

/** 小さな見本の高さ(画素)。表示の 2 倍 */
const THUMBNAIL_HEIGHT = 128

function Thumbnail({ tehon, stageRef }: { tehon: SavedTehon; stageRef: RefObject<PaperStage | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { id, landscape, texture, textureStrength, seed } = tehon.paper
  const size = paperSize(id, landscape)
  const width = Math.round(Math.min(144, (THUMBNAIL_HEIGHT * size.width) / size.height))
  const height = Math.round((width * size.height) / size.width)
  useEffect(() => {
    const image = stageRef.current?.renderThumbnail(
      tehon.strokes,
      { size: paperSize(id, landscape), texture, textureStrength, seed },
      width,
    )
    if (image) canvas.current?.getContext('2d')?.putImageData(image, 0, 0)
  }, [tehon, id, landscape, texture, textureStrength, seed, width, stageRef])
  return <canvas ref={canvas} className={panelStyles.shape} width={width} height={height} style={{ width: width / 2, height: height / 2 }} />
}

/** 入力した文字をお手本にする */
function TextTehon() {
  const source = useTehon((state) => state.source)
  const current = source?.kind === 'text' ? source : null
  const font = useBrushFont()
  const [available] = useState(() => FONT_STYLES.filter((style) => style === 'brush' || findFont(style)))
  const [text, setText] = useState(current?.text ?? '')
  const [style, setStyle] = useState<FontStyle>(current && available.includes(current.style) ? current.style : available[0]!)
  const { choose } = useTehon.getState()
  const fontMessage =
    current?.style !== 'brush' ? ''
    : font.status === 'loading' ? '毛筆の書体を読み込んでいます…'
    : font.status === 'failed' ? '毛筆の書体を読み込めず、端末の書体で見せています。通信を確かめて、もう一度お手本にしてください。'
    : font.missing ? `「${font.missing}」は毛筆の書体に無いため、端末の書体で見せています。`
    : ''

  function changeStyle(next: FontStyle) {
    setStyle(next)
    if (current) choose({ ...current, style: next })
  }

  return (
    <section className={styles.section}>
      <h3>文字から</h3>
      <TextField
        multiline
        rows={2}
        maxLength={MAX_TEXT}
        label="お手本にする文字"
        supportingText="改行すると、左の列に移ります"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {available.length > 1 && (
        <ChoiceGroup
          label="書体"
          options={available.map((value) => ({ value, label: FONT_LABELS[value] }))}
          value={style}
          onChange={changeStyle}
        />
      )}
      <div>
        <Button
          variant="filledTonal"
          color="secondary"
          size="m"
          disabled={text.trim() === ''}
          onClick={() => choose({ kind: 'text', text, style })}
        >
          この文字をお手本にする
        </Button>
      </div>
      <p role="status" className={panelStyles.note}>{fontMessage}</p>
    </section>
  )
}

/** 写真や画像をお手本にする */
function ImageTehon() {
  const input = useRef<HTMLInputElement>(null)
  const [hasFailed, setHasFailed] = useState(false)

  async function open(file: File | undefined) {
    if (!file) return
    try {
      await readImage(file)
      const bytes = await file.arrayBuffer()
      setHasFailed(false)
      useTehon.getState().choose({ kind: 'image', bytes, type: file.type })
    } catch {
      setHasFailed(true)
    }
  }

  return (
    <section className={styles.section}>
      <h3>画像から</h3>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="お手本にする画像"
        onChange={(event) => {
          void open(event.target.files?.[0])
          // 同じ画像を続けて選べるようにする
          event.target.value = ''
        }}
      />
      <div>
        <Button variant="filledTonal" color="secondary" size="m" icon={<Icon name="image" />} onClick={() => input.current?.click()}>
          画像を選ぶ
        </Button>
      </div>
      <p className={panelStyles.note}>画像はこの端末の中だけで使い、どこにも送りません。</p>
      {hasFailed && <p role="alert">この画像は読めませんでした。PNG か JPEG の画像を選んでください。</p>}
    </section>
  )
}
