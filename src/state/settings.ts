import { create } from 'zustand'
import type { BrushParams, InkParams } from '../engine/types'
import { DEFAULT_SETTINGS, parseSettings, type Settings } from './settingsSchema'

export type { BrushKind, Calibration, ColorSchemeSetting, Settings } from './settingsSchema'

const STORAGE_KEY = 'kakizome:settings'
/** 項目の意味を変えたら上げる。項目を足すだけなら、欠けた分が既定値になるので上げなくてよい */
const VERSION = 1
const SAVE_DELAY_MS = 300

type SettingsStore = Settings & {
  update: (changes: Partial<Settings>) => void
  reset: () => void
}

/** 保存を禁じている環境では localStorage に触れるだけで例外になる */
function load(): Settings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    const { version, settings } = (saved ?? {}) as { version?: unknown; settings?: unknown }
    return version === VERSION ? parseSettings(settings) : DEFAULT_SETTINGS
  } catch {
    return DEFAULT_SETTINGS
  }
}

function save(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, settings: parseSettings(settings) }))
  } catch {
    // 保存できなくても、今回の間は設定どおりに使える
  }
}

/** 利用者が選んだ設定だけを置く。書いている間に変わる値は入れない */
export const useSettings = create<SettingsStore>((set) => ({
  ...load(),
  update: (changes) => set(changes),
  reset: () => set(DEFAULT_SETTINGS),
}))

/** 変更を保存し続ける。スライダーを動かしている間は、まとめて 1 回にする */
export function startSavingSettings(): void {
  let timer = 0
  const flush = () => {
    if (!timer) return
    clearTimeout(timer)
    timer = 0
    save(useSettings.getState())
  }
  useSettings.subscribe(() => {
    clearTimeout(timer)
    timer = window.setTimeout(flush, SAVE_DELAY_MS)
  })
  // スマホでは、閉じる直前に beforeunload が届かないことがある
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush())
  window.addEventListener('pagehide', flush)
}

/** 今選んでいる筆 */
export function currentBrush({ brushKind, brushSizes, brushAngle }: Settings): BrushParams {
  return { size: brushSizes[brushKind], angle: brushAngle }
}

/** 今持っている筆と墨。名前を書く間は、名前用の小筆になる */
export function currentTools(settings: Settings, isNaming: boolean): { brush: BrushParams; ink: Omit<InkParams, 'load'> } {
  const { name, ink } = settings
  return isNaming ? { brush: { size: name.size, angle: name.angle }, ink: name.ink } : { brush: currentBrush(settings), ink }
}
