import { create } from 'zustand'
import { loadAfter } from '../engine/brush/BrushTip'
import { INK_MODEL } from '../engine/brush/ink'
import type { Stroke } from '../engine/types'
import { useSettings } from './settings'

type ArtworkStore = {
  strokes: readonly Stroke[]
  /** 取り消した線。新しく書くと消える */
  undone: readonly Stroke[]
  /** 次に書くときの、筆に含まれる墨。0..1 */
  load: number
  add: (stroke: Stroke) => void
  undo: () => void
  redo: () => void
  clear: () => void
  /** 墨をつける */
  reload: () => void
}

/** 1 画を書き終えた後に、筆に残る墨 */
function nextLoad(stroke: Stroke): number {
  const rest = loadAfter(stroke)
  return useSettings.getState().manualInk ? rest : Math.min(1, rest + INK_MODEL.reload)
}

/** 書いている作品の線。紙は state/paper.ts にある */
export const useArtwork = create<ArtworkStore>((set) => ({
  strokes: [],
  undone: [],
  load: 1,
  add: (stroke) => set(({ strokes }) => ({ strokes: [...strokes, stroke], undone: [], load: nextLoad(stroke) })),
  undo: () =>
    set(({ strokes, undone }) => {
      const last = strokes.at(-1)
      // 墨の量も、その 1 画を書く前に戻す
      return last ? { strokes: strokes.slice(0, -1), undone: [...undone, last], load: last.ink.load } : {}
    }),
  redo: () =>
    set(({ strokes, undone }) => {
      const last = undone.at(-1)
      return last ? { strokes: [...strokes, last], undone: undone.slice(0, -1), load: nextLoad(last) } : {}
    }),
  clear: () => set({ strokes: [], undone: [], load: 1 }),
  reload: () => set({ load: 1 }),
}))
