import { create } from 'zustand'
import type { Stroke } from '../engine/types'

type ArtworkStore = {
  strokes: readonly Stroke[]
  /** 取り消した線。新しく書くと消える */
  undone: readonly Stroke[]
  add: (stroke: Stroke) => void
  undo: () => void
  redo: () => void
  clear: () => void
}

/** 書いている作品の線。紙は state/paper.ts にある */
export const useArtwork = create<ArtworkStore>((set) => ({
  strokes: [],
  undone: [],
  add: (stroke) => set(({ strokes }) => ({ strokes: [...strokes, stroke], undone: [] })),
  undo: () =>
    set(({ strokes, undone }) => {
      const last = strokes.at(-1)
      return last ? { strokes: strokes.slice(0, -1), undone: [...undone, last] } : {}
    }),
  redo: () =>
    set(({ strokes, undone }) => {
      const last = undone.at(-1)
      return last ? { strokes: [...strokes, last], undone: undone.slice(0, -1) } : {}
    }),
  clear: () => set({ strokes: [], undone: [] }),
}))
