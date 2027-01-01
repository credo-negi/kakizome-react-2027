import { create } from 'zustand'
import { DEFAULT_PAPER, type Paper } from '../paper/paper'

export type { Paper } from '../paper/paper'

type PaperStore = Paper & {
  update: (changes: Partial<Paper>) => void
}

/** 書いている作品の紙 */
export const usePaper = create<PaperStore>((set) => ({
  ...DEFAULT_PAPER,
  update: (changes) => set(changes),
}))
