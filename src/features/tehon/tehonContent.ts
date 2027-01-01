import type { TehonContent, TehonPlace } from '../../engine/render/tehon'
import type { Size } from '../../engine/types'
import { placeCharacters, type Adjustment, type InkBox } from '../../paper/characters'
import { paperSize } from '../../paper/sizes'
import type { Underlay } from '../../paper/underlay'
import type { TehonSource, TehonView } from '../../state/tehon'
import { loadBrushFont } from './brushFont'
import { fontFamily } from './fonts'

/** 文字を描く細かさの上限(画素) */
const TEXT_PIXELS = 3_000_000
/** 写真の長い辺の上限(画素) */
const IMAGE_SIDE = 2048

export async function tehonContent(source: TehonSource, paper: Size, underlay: Underlay, adjustment: Adjustment): Promise<TehonContent> {
  if (source.kind === 'strokes') {
    const { id, landscape, texture, seed } = source.paper
    return { kind: 'strokes', strokes: source.strokes, size: paperSize(id, landscape), paper: { texture, seed } }
  }
  if (source.kind === 'text') {
    if (source.style === 'brush') await loadBrushFont(source.text)
    return { kind: 'picture', source: drawText(source, paper, underlay, adjustment), size: paper, isMask: true }
  }
  const canvas = await readImage(new Blob([source.bytes], { type: source.type }))
  return { kind: 'picture', source: canvas, size: { width: canvas.width, height: canvas.height }, isMask: false }
}

/** 紙に収まる大きさで中央に置き、そこから利用者の調整を加える */
export function tehonPlace(content: Size, paper: Size, { size, dx, dy, opacity, isShown }: TehonView): TehonPlace {
  const scale = Math.min(paper.width / content.width, paper.height / content.height) * size
  return {
    scale,
    x: (paper.width - content.width * scale) / 2 + dx * paper.width,
    y: (paper.height - content.height * scale) / 2 + dy * paper.height,
    opacity: isShown ? opacity : 0,
  }
}

/** 測るときの字の大きさ(画素) */
const MEASURE_SIZE = 200

function drawText({ text, style }: TehonSource & { kind: 'text' }, paper: Size, underlay: Underlay, adjustment: Adjustment): HTMLCanvasElement {
  const scale = Math.sqrt(TEXT_PIXELS / (paper.width * paper.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(paper.width * scale)
  canvas.height = Math.round(paper.height * scale)
  const context = canvas.getContext('2d')!
  const family = fontFamily(style)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const measure = (char: string): InkBox => {
    context.font = `${MEASURE_SIZE}px ${family}`
    const box = context.measureText(char)
    return {
      left: -box.actualBoundingBoxLeft / MEASURE_SIZE,
      top: -box.actualBoundingBoxAscent / MEASURE_SIZE,
      right: box.actualBoundingBoxRight / MEASURE_SIZE,
      bottom: box.actualBoundingBoxDescent / MEASURE_SIZE,
    }
  }
  for (const { char, x, y, size, isRotated } of placeCharacters(text, paper, underlay, measure, adjustment)) {
    context.setTransform(1, 0, 0, 1, x * scale, y * scale)
    if (isRotated) context.rotate(Math.PI / 2)
    context.font = `${size * scale}px ${family}`
    context.fillText(char, 0, 0)
  }
  return canvas
}

/** 読めない形式なら例外になる */
export async function readImage(image: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(image)
  try {
    const element = new Image()
    element.src = url
    await element.decode()
    // 大きさの決まっていない SVG では 0 になる
    const [width, height] = [element.naturalWidth || 1000, element.naturalHeight || 1000]
    const scale = Math.min(1, IMAGE_SIDE / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    canvas.getContext('2d')!.drawImage(element, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}
