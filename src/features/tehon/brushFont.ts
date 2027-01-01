import { create } from 'zustand'

/** 毛筆の書体。リポジトリには入れず、使うときに Google Fonts から読み込む */
export const BRUSH_FONT = 'Yuji Syuku'
const URL = 'https://fonts.googleapis.com/css2?family=Yuji+Syuku&display=block'
/** つながりにくいときに、いつまでもお手本が出ないのを防ぐ */
const TIMEOUT_MS = 10_000

type BrushFontState = {
  status: 'ready' | 'loading' | 'failed'
  /** この書体に無い字 */
  missing: string
}

export const useBrushFont = create<BrushFontState>(() => ({ status: 'ready', missing: '' }))

let sheet: Promise<void> | null = null

/** 書体は字の範囲ごとに分かれていて、どのファイルに入っているかがここに書いてある */
function loadSheet(): Promise<void> {
  sheet ??= new Promise<void>((resolve, reject) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: URL })
    link.onload = () => resolve()
    link.onerror = () => {
      // 次に選んだとき、もう一度試せるようにする
      link.remove()
      sheet = null
      reject(new Error('毛筆の書体を読み込めませんでした'))
    }
    document.head.append(link)
  })
  return sheet
}

async function loadCharacters(text: string): Promise<string> {
  await loadSheet()
  const characters = [...new Set(text.replace(/\s/gu, ''))]
  const faces = await Promise.all(characters.map((char) => document.fonts.load(`32px "${BRUSH_FONT}"`, char)))
  return characters.filter((_, i) => faces[i]!.length === 0).join('')
}

let latest = 0
let loadedText = ''

/** その文字を描けるようにする。読み込めなくても例外にせず、結果を useBrushFont に残す */
export async function loadBrushFont(text: string): Promise<void> {
  if (text === loadedText) return
  const turn = ++latest
  const finish = (state: BrushFontState) => turn === latest && useBrushFont.setState(state)
  loadedText = ''
  finish({ status: 'loading', missing: '' })
  let timer = 0
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error('時間切れ')), TIMEOUT_MS)
  })
  try {
    const missing = await Promise.race([loadCharacters(text), timeout])
    if (turn === latest) loadedText = text
    finish({ status: 'ready', missing })
  } catch {
    finish({ status: 'failed', missing: '' })
  } finally {
    clearTimeout(timer)
  }
}
