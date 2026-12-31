import { create } from 'zustand'
import type { Underlay } from '../paper/underlay'

export type ColorSchemeSetting = 'system' | 'light' | 'dark'

type Settings = {
  colorScheme: ColorSchemeSetting
  underlay: Underlay
}

type SettingsStore = Settings & {
  update: (changes: Partial<Settings>) => void
}

const defaults: Settings = {
  colorScheme: 'system',
  underlay: { kind: 'none', columns: 2, rows: 3, rules: 5 },
}

/** 利用者が選んだ設定だけを置く。書いている間に変わる値は入れない */
export const useSettings = create<SettingsStore>((set) => ({
  ...defaults,
  update: (changes) => set(changes),
}))
