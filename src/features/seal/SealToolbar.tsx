import { SEAL_SIZE } from '../../paper/signature'
import { useArtwork } from '../../state/artwork'
import { useMode } from '../../state/mode'
import { FloatingToolbar, ToolbarButton } from '../../ui'

const TURN = (5 * Math.PI) / 180

type SealToolbarProps = {
  id: string
  orientation: 'horizontal' | 'vertical'
  onUndo: () => void
  onAnnounce: (text: string) => void
}

/** 印を動かしている間、道具の代わりに出す */
export function SealToolbar({ id, orientation, onUndo, onAnnounce }: SealToolbarProps) {
  const seal = useArtwork((state) => state.seals.find((each) => each.id === id))
  const { updateSeal, setSeals } = useArtwork.getState()
  const { editSeal } = useMode.getState()
  if (!seal) return null

  const turn = (by: number) => {
    const angle = seal.angle + by
    updateSeal(id, { angle }, `${id}:angle`)
    onAnnounce(`向き ${Math.round((angle * 180) / Math.PI)}°`)
  }
  const resize = (rate: number) => {
    // 小さい印でも、1 回で必ず変わるようにする
    const step = Math.max(1, Math.round(seal.size * 0.08)) * rate
    const size = Math.min(SEAL_SIZE.max, Math.max(SEAL_SIZE.min, seal.size + step))
    updateSeal(id, { size }, `${id}:size`)
    onAnnounce(`大きさ ${size} mm`)
  }
  function remove() {
    const rest = useArtwork.getState().seals.filter((each) => each.id !== id)
    setSeals(rest)
    editSeal(rest.at(-1)?.id ?? null)
    onAnnounce('印を消しました')
  }

  return (
    <FloatingToolbar aria-label="落款" orientation={orientation}>
      <ToolbarButton icon="rotate_left" label="左回り" onClick={() => turn(-TURN)} />
      <ToolbarButton icon="rotate_right" label="右回り" onClick={() => turn(TURN)} />
      <ToolbarButton icon="remove" label="小さく" disabled={seal.size <= SEAL_SIZE.min} onClick={() => resize(-1)} />
      <ToolbarButton icon="add" label="大きく" disabled={seal.size >= SEAL_SIZE.max} onClick={() => resize(1)} />
      <ToolbarButton icon="delete" label="消す" onClick={remove} />
      <ToolbarButton icon="undo" label="戻す" onClick={onUndo} />
      <ToolbarButton icon="check" label="できた" active onClick={() => editSeal(null)} />
    </FloatingToolbar>
  )
}
