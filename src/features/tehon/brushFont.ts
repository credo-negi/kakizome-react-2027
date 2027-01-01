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
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', crossOrigin: 'anonymous', href: URL })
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

/** 読み込みを終えた字。値は、この書体にあるかどうか */
const known = new Map<string, boolean>()
const charactersOf = (text: string) => [...new Set(text.replace(/\s/gu, ''))]
const missingIn = (characters: readonly string[]) => characters.filter((char) => !known.get(char)).join('')

async function loadCharacters(characters: readonly string[]): Promise<void> {
  await loadSheet()
  await Promise.all(
    characters.map(async (char) => {
      const faces = await document.fonts.load(`32px "${BRUSH_FONT}"`, char)
      known.set(char, faces.length > 0)
    }),
  )
}

/** その文字を描けるようにする。読み込めなくても例外にしない */
export async function requestBrushFont(text: string): Promise<{ status: 'ready' | 'failed'; missing: string }> {
  const characters = charactersOf(text)
  const rest = characters.filter((char) => !known.has(char))
  if (rest.length === 0) return { status: 'ready', missing: missingIn(characters) }
  let timer = 0
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error('時間切れ')), TIMEOUT_MS)
  })
  try {
    await Promise.race([loadCharacters(rest), timeout])
    return { status: 'ready', missing: missingIn(characters) }
  } catch {
    return { status: 'failed', missing: '' }
  } finally {
    clearTimeout(timer)
  }
}

let latest = 0

/** お手本の文字のために読み込み、進み具合を useBrushFont に残す */
export async function loadBrushFont(text: string): Promise<void> {
  const turn = ++latest
  const isKnown = charactersOf(text).every((char) => known.has(char))
  if (!isKnown) useBrushFont.setState({ status: 'loading', missing: '' })
  const result = await requestBrushFont(text)
  if (turn === latest) useBrushFont.setState(result)
}
