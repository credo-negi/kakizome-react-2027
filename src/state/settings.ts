import { create } from 'zustand'
import type { BrushParams, InkParams } from '../engine/types'
import type { Underlay } from '../paper/underlay'

export type ColorSchemeSetting = 'system' | 'light' | 'dark'

type Settings = {
  brush: BrushParams
  ink: InkParams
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
  ink: { density: 1 },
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
