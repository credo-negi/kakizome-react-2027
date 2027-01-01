import type { Size } from '../../engine/types'
import { paperSize } from '../../paper/sizes'
import { usePaper } from '../../state/paper'
import { useSettings } from '../../state/settings'
import { useTehon } from '../../state/tehon'
import type { PaperStage } from '../stage/PaperStage'
import { tehonContent, tehonPlace } from './tehonContent'

/** お手本の変更を、React を経由せずに紙へ伝える。返り値で止める */
export function connectTehon(stage: PaperStage): () => void {
  /** 中身を作り直すかどうかを決める条件。文字は紙とマス目に合わせて組む */
  let built: readonly unknown[] = []
  let size: Size | null = null
  let isDisposed = false

  /** マス目に入れた文字は、字ごとに大きさと位置を変えて組むので、後から全体を動かさない */
  const isInGrid = () => useTehon.getState().source?.kind === 'text' && useSettings.getState().underlay.kind === 'grid'

  const place = () => {
    const { id, landscape } = usePaper.getState()
    const { view } = useTehon.getState()
    if (size) stage.setTehonPlace(tehonPlace(size, paperSize(id, landscape), isInGrid() ? { ...view, size: 1, dx: 0, dy: 0 } : view))
  }

  const apply = async () => {
    const { source, view } = useTehon.getState()
    const { id, landscape } = usePaper.getState()
    const { underlay } = useSettings.getState()
    if (!view.isShown) stage.stopTehon()
    const adjusted = isInGrid() ? [view.size, view.dx, view.dy] : [view.gapX, view.gapY]
    const conditions = source?.kind === 'text' ? [source, id, landscape, underlay, ...adjusted] : [source]
    if (conditions.length === built.length && conditions.every((condition, i) => condition === built[i])) {
      place()
      return
    }
    const isSameSource = source === built[0]
    built = conditions
    if (isSameSource) {
      // 調整している間は、前の姿を見せたまま、1 フレームに 1 回だけ組み直す
      await new Promise(requestAnimationFrame)
      if (isDisposed || built !== conditions) return
    } else {
      size = null
      stage.setTehon(null)
    }
    if (!source) return
    const content = await tehonContent(source, paperSize(id, landscape), underlay, view).catch(() => null)
    // 作っている間に、別のお手本や紙に替わっていたら捨てる
    if (isDisposed || built !== conditions || !content) return
    size = content.size
    place()
    stage.setTehon(content)
  }

  void apply()
  const cleanups = [useTehon, usePaper, useSettings].map((store) => store.subscribe(() => void apply()))
  return () => {
    isDisposed = true
    for (const cleanup of cleanups) cleanup()
  }
}
