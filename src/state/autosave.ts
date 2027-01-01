import { create } from 'zustand'
import { ENGINE_VERSION } from '../engine/version'
import { loadDraft, saveDraft } from '../storage/draft'
import { useArtwork } from './artwork'
import { usePaper } from './paper'

/** 保存の仕組みが応答しないとき、待つのをやめて書けるようにするまでの時間 */
const LOAD_TIMEOUT_MS = 2000

/** 書きかけを、この端末に残せているか */
export const useAutosave = create<{ isWorking: boolean }>(() => ({ isWorking: false }))

/** 書きかけを復元し、以後の変更を保存し続ける。復元を終えてから画面を出すこと */
export async function startAutosave(): Promise<void> {
  try {
    const timeout = new Promise<never>((_, reject) => setTimeout(reject, LOAD_TIMEOUT_MS, new Error('timeout')))
    const draft = await Promise.race([loadDraft(), timeout])
    if (draft) {
      usePaper.setState(draft.paper)
      useArtwork.setState({ strokes: draft.strokes, load: draft.load })
    }
  } catch {
    // 読めなかった書きかけを上書きして消さないよう、今回は保存もしない
    return
  }
  useAutosave.setState({ isWorking: true })

  let isDirty = false
  let isSaving = false
  // 保存している間の変更は、終わってからまとめて 1 回で保存する
  const save = async () => {
    isDirty = true
    if (isSaving) return
    isSaving = true
    while (isDirty) {
      isDirty = false
      const { strokes, load } = useArtwork.getState()
      const { id, landscape, texture, textureStrength, seed } = usePaper.getState()
      const paper = { id, landscape, texture, textureStrength, seed }
      const isWorking = await saveDraft({ engineVersion: ENGINE_VERSION, paper, strokes, load }).then(
        () => true,
        () => false,
      )
      useAutosave.setState({ isWorking })
    }
    isSaving = false
  }
  useArtwork.subscribe(save)
  usePaper.subscribe(save)
  // 前に失敗した分を、閉じられる前にもう一度試す
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && !useAutosave.getState().isWorking) void save()
  })
}
