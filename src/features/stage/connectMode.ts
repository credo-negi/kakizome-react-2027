import { nameArea, sealArea, type PaperRect } from '../../paper/signature'
import { paperSize } from '../../paper/sizes'
import { useArtwork } from '../../state/artwork'
import { useMode } from '../../state/mode'
import { usePaper } from '../../state/paper'
import type { PaperStage } from './PaperStage'

/** 印と、名前を書く・印を動かすときの拡大を、紙へ伝える。返り値で止める */
export function connectMode(stage: PaperStage): () => void {
  let focused = ''

  function apply() {
    const { seals } = useArtwork.getState()
    const { isNaming, sealId } = useMode.getState()
    const seal = seals.find(({ id }) => id === sealId)
    if (sealId !== null && !seal) {
      // 取り消しなどで、動かしていた印が無くなった
      useMode.getState().editSeal(seals.at(-1)?.id ?? null)
      return
    }
    stage.setSeals(seals, sealId)
    const { id, landscape } = usePaper.getState()
    const size = paperSize(id, landscape)
    const kind = seal ? 'seal' : isNaming ? 'name' : ''
    const next = kind && `${kind}:${id}:${landscape}`
    if (next === focused) return
    focused = next
    const area: PaperRect | null = seal ? sealArea(size, seal) : isNaming ? nameArea(size) : null
    stage.focusOn(area)
  }

  apply()
  const cleanups = [useArtwork, useMode, usePaper].map((store) => store.subscribe(apply))
  return () => {
    for (const cleanup of cleanups) cleanup()
  }
}
