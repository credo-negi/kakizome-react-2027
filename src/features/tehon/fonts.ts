import type { FontStyle } from '../../state/tehon'
import { BRUSH_FONT } from './brushFont'

/**
 * 端末に入っていることがある書体の名前。フォントは同梱しない。
 * 端末にある書体の一覧を得る API は HTTPS 専用で対応も狭いため、名前を順に試す。
 */
const FONTS: Record<Exclude<FontStyle, 'brush'> | 'mincho', readonly string[]> = {
  gyosho: ['HGS行書体', 'HG行書体', 'HGP行書体', 'HGSGyoshotai', 'HGGyoshotai', 'HGPGyoshotai'],
  kaisho: ['HGS正楷書体-PRO', 'HG正楷書体-PRO', 'HGP正楷書体-PRO', 'HGSeikaishotaiPRO', 'AR楷書体M'],
  kyokasho: [
    'YuKyokasho', 'YuKyokasho Yoko', 'UD デジタル 教科書体 N-R', 'UD Digi Kyokasho N-R', 'UD デジタル 教科書体 NK-R',
    'UD Digi Kyokasho NK-R', 'HGS教科書体', 'HG教科書体', 'HGKyokashotai', 'Klee', 'Klee One',
  ],
  mincho: ['Hiragino Mincho ProN', 'YuMincho', 'Yu Mincho', 'BIZ UDMincho', 'Noto Serif CJK JP', 'Noto Serif JP'],
}

export const FONT_LABELS: Record<FontStyle, string> = {
  brush: '毛筆',
  gyosho: '行書',
  kaisho: '楷書',
  kyokasho: '教科書体',
}

const PROBE = '永あ'
let context: CanvasRenderingContext2D | null = null
const found = new Map<string, boolean>()

function draw(font: string): string {
  context ??= Object.assign(document.createElement('canvas'), { width: 64, height: 32 }).getContext('2d', { willReadFrequently: true })
  if (!context) return ''
  context.clearRect(0, 0, 64, 32)
  context.font = `28px ${font}`
  context.textBaseline = 'top'
  context.fillText(PROBE, 0, 0)
  return context.getImageData(0, 0, 64, 32).data.join()
}

/** 無い書体を指定すると、後ろに並べた書体で描かれることを利用して見分ける */
function hasFont(name: string): boolean {
  let result = found.get(name)
  if (result === undefined) {
    const withSans = draw(`"${name}", sans-serif`)
    result = withSans === draw(`"${name}", serif`) && withSans !== draw('sans-serif')
    found.set(name, result)
  }
  return result
}

/** その書体が端末にあれば名前を、無ければ null を返す */
export function findFont(style: keyof typeof FONTS): string | null {
  return FONTS[style].find(hasFont) ?? null
}

/** CSS の font-family。無い書体や無い字は、筆の形に近い順に代える */
export function fontFamily(style: FontStyle): string {
  const substitutes = (['kaisho', 'kyokasho', 'mincho'] as const).map(findFont)
  const names = [style === 'brush' ? BRUSH_FONT : findFont(style), ...substitutes].filter((name) => name !== null)
  return [...names.map((name) => `"${name}"`), 'serif'].join(', ')
}
