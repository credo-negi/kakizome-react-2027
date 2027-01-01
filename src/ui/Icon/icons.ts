const ICON_NAMES = [
  'add', 'approval', 'brush', 'check', 'close', 'content_copy', 'delete', 'description', 'download', 'fit_screen', 'image', 'menu_book',
  'more_horiz', 'play_arrow', 'redo', 'remove', 'rotate_left', 'rotate_right', 'share', 'signature',
  'skip_next', 'stop', 'undo', 'visibility', 'visibility_off',
  'water_drop',
] as const

export type IconName = (typeof ICON_NAMES)[number]

/** ライブラリの BottomSheet と SideSheet が内部で使うもの */
const LIBRARY_ICON_NAMES = ['arrow_back', 'close', 'unfold_less', 'unfold_more']

/**
 * アイコンのフォントを、使う分だけ読み込む。
 *
 * index.html に置くと、配信が遅いときに画面全体が待たされるため、画面を出した後に読み込む。
 * 読み込めるまでアイコンは隠れている(index.css)。
 */
export async function loadIcons(): Promise<void> {
  // icon_names は名前順でないと受け付けられない
  const names = [...new Set([...ICON_NAMES, ...LIBRARY_ICON_NAMES])].sort().join(',')
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  // 中身の読めない応答として保存すると、オフライン用の領域を大きく使う
  link.crossOrigin = 'anonymous'
  link.href = `https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:FILL@0..1&icon_names=${names}&display=block`
  const loaded = new Promise((resolve, reject) => {
    link.onload = resolve
    link.onerror = reject
  })
  document.head.append(link)
  try {
    await loaded
    const faces = await document.fonts.load("24px 'Material Symbols Outlined'", names)
    if (faces.length > 0) document.documentElement.dataset.iconsReady = ''
  } catch {
    // 圏外など。ボタンには文字の名前もあるため、アイコンなしで続ける
  }
}
