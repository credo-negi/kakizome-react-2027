import { create } from 'zustand'
import type { BrushParams, InkParams } from '../engine/types'
import type { Underlay } from '../paper/underlay'

export type ColorSchemeSetting = 'system' | 'light' | 'dark'

type Settings = {
  brush: BrushParams
  /** 墨の残量は書くたびに変わるので、state/artwork.ts にある */
  ink: Omit<InkParams, 'load'>
  /** 墨を自分で付ける。切のときは、1 画ごとに少しずつ戻る */
  manualInk: boolean
  /** 指で書くとき、筆先を指の少し上に出す */
  fingerOffset: boolean
  /** ペンを使っていても、指で書けるようにする */
  fingerWithPen: boolean
  colorScheme: ColorSchemeSetting
  underlay: Underlay
}

type SettingsStore = Settings & {
  update: (changes: Partial<Settings>) => void
}

const defaults: Settings = {
  brush: { size: 22, angle: (207 * Math.PI) / 180 },
  ink: { density: 1, dryness: 0.35, bleed: 0.2 },
  manualInk: false,
  fingerOffset: false,
  fingerWithPen: false,
  colorScheme: 'system',
  underlay: { kind: 'none', columns: 2, rows: 3, rules: 5 },
}

/** 利用者が選んだ設定だけを置く。書いている間に変わる値は入れない */
export const useSettings = create<SettingsStore>((set) => ({
  ...defaults,
  update: (changes) => set(changes),
}))
