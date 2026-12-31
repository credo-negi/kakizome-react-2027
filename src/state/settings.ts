import { create } from 'zustand'

export type ColorSchemeSetting = 'system' | 'light' | 'dark'

type Settings = {
  colorScheme: ColorSchemeSetting
}

type SettingsStore = Settings & {
  update: (changes: Partial<Settings>) => void
}

const defaults: Settings = { colorScheme: 'system' }

/** 利用者が選んだ設定だけを置く。書いている間に変わる値は入れない */
export const useSettings = create<SettingsStore>((set) => ({
  ...defaults,
  update: (changes) => set(changes),
}))
