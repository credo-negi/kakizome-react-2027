import { create } from 'zustand'
import { loadCurrentTehon, saveCurrentTehon } from '../storage/tehons'
import { DEFAULT_TEHON_VIEW, type TehonSource, type TehonView } from '../storage/tehonSchema'

export type { FontStyle, SavedTehon, TehonSource, TehonView } from '../storage/tehonSchema'

const SAVE_DELAY_MS = 300

type TehonStore = {
  source: TehonSource | null
  view: TehonView
  /** お手本を替える。濃さと速さは引き継ぐ。位置・大きさ・間隔は、文字を直しただけなら引き継ぎ、ほかは元に戻す */
  choose: (source: TehonSource | null) => void
  updateView: (changes: Partial<TehonView>) => void
}

/** 今なぞっているお手本。作品とは別に持ち、画像の書き出しには入れない */
export const useTehon = create<TehonStore>((set) => ({
  source: null,
  view: DEFAULT_TEHON_VIEW,
  choose: (source) =>
    set(({ source: last, view }) => {
      const isEdit = source?.kind === 'text' && last?.kind === 'text'
      const { size, dx, dy, gapX, gapY } = isEdit ? view : DEFAULT_TEHON_VIEW
      return { source, view: { ...view, isShown: true, size, dx, dy, gapX, gapY } }
    }),
  updateView: (changes) => set(({ view }) => ({ view: { ...view, ...changes } })),
}))

/** 前のお手本を復元し、以後の変更を保存する。残せなくても、今回の間は使える */
export async function startTehon(): Promise<void> {
  const loaded = await loadCurrentTehon().catch(() => null)
  // 読み込む前に利用者が選んでいたら、そちらを優先する
  if (loaded?.source && !useTehon.getState().source) useTehon.setState(loaded)

  let saved = loaded?.source ? useTehon.getState().source : null
  let timer = 0
  const flush = () => {
    if (!timer) return
    clearTimeout(timer)
    timer = 0
    const { source, view } = useTehon.getState()
    const isChanged = source !== saved
    saved = source
    saveCurrentTehon(view, isChanged ? source : undefined).catch(() => {})
  }
  const schedule = () => {
    clearTimeout(timer)
    timer = window.setTimeout(flush, SAVE_DELAY_MS)
  }
  if (useTehon.getState().source !== saved) schedule()
  useTehon.subscribe(schedule)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush())
  window.addEventListener('pagehide', flush)
}
