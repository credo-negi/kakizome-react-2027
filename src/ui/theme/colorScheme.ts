type Setting = 'system' | 'light' | 'dark'

const systemDark = matchMedia('(prefers-color-scheme: dark)')
let current: Setting = 'system'

/**
 * 配色を html 要素に反映する。
 *
 * ライブラリの ThemeProvider は使わない。色が最初の描画の後に反映され、既定の緑が一瞬見えるため。
 * 部品は CSS 変数だけを参照するので、colors.css と属性の切り替えだけで配色が変わる。
 */
export function applyColorScheme(setting: Setting): void {
  current = setting
  const isDark = setting === 'dark' || (setting === 'system' && systemDark.matches)
  document.documentElement.dataset.omrColorScheme = isDark ? 'dark' : 'light'

  const surface = getComputedStyle(document.documentElement).getPropertyValue('--omr-color-surface')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', surface.trim())
}

systemDark.addEventListener('change', () => applyColorScheme(current))
