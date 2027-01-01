import type { Size, View } from '../engine/types'

export type Point = { x: number; y: number }

/** 紙を置いてよい範囲。ツールバーなどを避けた、画面上の長方形(CSS px) */
export type Area = Size & { left: number; top: number }

/** 1mm あたりの最大の大きさ。墨のテクスチャの細かさに合わせ、ぼやけるほどは拡大しない */
const MAX_SCALE = 8
/** 範囲の外へ引っ張ったときに、動きをどれだけ残すか */
const RESISTANCE = 0.35

export const toPaper = (view: View, { x, y }: Point): Point => ({ x: (x - view.x) / view.scale, y: (y - view.y) / view.scale })
export const toScreen = (view: View, { x, y }: Point): Point => ({ x: x * view.scale + view.x, y: y * view.scale + view.y })

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const centerOf = (area: Area): Point => ({ x: area.left + area.width / 2, y: area.top + area.height / 2 })

function scaleRange(paper: Size, area: Area) {
  const min = Math.min(area.width / paper.width, area.height / paper.height)
  return { min, max: Math.max(MAX_SCALE, min) }
}

/** pivot の下にある紙の位置を変えずに、拡大率だけを変える */
function scaleAbout(view: View, scale: number, pivot: Point): View {
  const anchor = toPaper(view, pivot)
  return { scale, x: pivot.x - anchor.x * scale, y: pivot.y - anchor.y * scale }
}

/** 紙全体が収まる表示 */
export function fitView(paper: Size, area: Area): View {
  const { min } = scaleRange(paper, area)
  return clampView({ scale: min, x: 0, y: 0 }, paper, area)
}

/** 紙の一部が、ちょうど収まる表示 */
export function focusView(rect: Size & Point, paper: Size, area: Area): View {
  const scale = Math.min(MAX_SCALE, area.width / rect.width, area.height / rect.height)
  const center = centerOf(area)
  return clampView(
    { scale, x: center.x - (rect.x + rect.width / 2) * scale, y: center.y - (rect.y + rect.height / 2) * scale },
    paper,
    area,
  )
}

/** 拡大率を変えずに位置だけを収める。範囲より小さい向きは中央に置き、大きい向きは隙間を作らない */
function placeWithin({ scale, x, y }: View, paper: Size, area: Area): View {
  const along = (position: number, length: number, start: number, room: number) =>
    length <= room ? start + (room - length) / 2 : clamp(position, start + room - length, start)
  return {
    scale,
    x: along(x, paper.width * scale, area.left, area.width),
    y: along(y, paper.height * scale, area.top, area.height),
  }
}

/** 拡大率と位置を、許される範囲に収める */
export function clampView(view: View, paper: Size, area: Area, pivot = centerOf(area)): View {
  const { min, max } = scaleRange(paper, area)
  return placeWithin(scaleAbout(view, clamp(view.scale, min, max), pivot), paper, area)
}

/** 範囲の外へは、引っ張るほど重くなるように動かす */
export function resistView(view: View, paper: Size, area: Area): View {
  const { x, y } = placeWithin(view, paper, area)
  return { scale: view.scale, x: x + (view.x - x) * RESISTANCE, y: y + (view.y - y) * RESISTANCE }
}

export type Pinch = { center: Point; distance: number }

/** 2 本指の操作。始めに指の下にあった紙の位置が、ずっと指の下に来る */
export function pinchView(startView: View, start: Pinch, now: Pinch, paper: Size, area: Area): View {
  const { min, max } = scaleRange(paper, area)
  const wanted = startView.scale * (Math.max(1, now.distance) / Math.max(1, start.distance))
  const allowed = clamp(wanted, min, max)
  const scale = allowed * (wanted / allowed) ** RESISTANCE
  const anchor = toPaper(startView, start.center)
  return resistView({ scale, x: now.center.x - anchor.x * scale, y: now.center.y - anchor.y * scale }, paper, area)
}

/** ホイールやキー操作。行き過ぎさせず、その場で範囲に収める */
export function zoomView(view: View, factor: number, pivot: Point, paper: Size, area: Area): View {
  const { min, max } = scaleRange(paper, area)
  return clampView(scaleAbout(view, clamp(view.scale * factor, min, max), pivot), paper, area)
}

export function panView(view: View, dx: number, dy: number, paper: Size, area: Area): View {
  return clampView({ ...view, x: view.x + dx, y: view.y + dy }, paper, area)
}

export function interpolateView(from: View, to: View, t: number): View {
  const mix = (a: number, b: number) => a + (b - a) * t
  return { scale: mix(from.scale, to.scale), x: mix(from.x, to.x), y: mix(from.y, to.y) }
}
