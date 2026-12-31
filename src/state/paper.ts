import { create } from 'zustand'
import type { PaperTextureId } from '../engine/types'
import type { PaperId } from '../paper/sizes'

/** 書いている作品の紙。Artwork.paper と同じ形にする(docs/brush-engine.md) */
export type Paper = {
  id: PaperId
  landscape: boolean
  texture: PaperTextureId
  textureStrength: number
  /** 紙の模様を決める乱数種。同じ値なら同じ紙になる */
  seed: number
}

type PaperStore = Paper & {
  update: (changes: Partial<Paper>) => void
}

export const usePaper = create<PaperStore>((set) => ({
  id: 'hanshi',
  landscape: false,
  texture: 'hanshi',
  textureStrength: 0.6,
  seed: 2027,
  update: (changes) => set(changes),
}))
