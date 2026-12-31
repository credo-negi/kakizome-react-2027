import type { Pinch, Point } from '../paper/viewport'

export type ViewGestureHandlers = {
  /** 2 本目の指が触れた。書いている途中などで動かせないときは false を返す */
  canPinch: (now: number) => boolean
  /** 1 本指でも紙を動かすか(ペンを使っているとき) */
  isFingerForMoving: () => boolean
  /** 指をすべて無視するか(ペンで書いている間の手のひら) */
  ignoresTouch: () => boolean
  onPinchStart: (pinch: Pinch) => void
  onPinch: (pinch: Pinch) => void
  onPinchEnd: () => void
  onPan: (dx: number, dy: number) => void
  onZoom: (factor: number, pivot: Point) => void
}

/** Safari だけにある、トラックパッドの拡大操作 */
type SafariGestureEvent = UIEvent & { scale: number; clientX: number; clientY: number }

/**
 * 紙の移動と拡大縮小の操作を受け取る。1 本指とペンは、StrokeInput が書くために使う。
 *
 * ホイールなどは passive: false でないと、ページ自体の拡大を止められない。
 * React の props では指定できないため、直接登録する。
 */
export function attachViewGestures(
  element: HTMLElement,
  handlers: ViewGestureHandlers,
): { cancel: () => void; dispose: () => void } {
  const touches = new Map<number, Point>()
  let isPinching = false
  let drag: { id: number; at: Point } | null = null
  let gestureScale = 1

  const local = (event: { clientX: number; clientY: number }): Point => {
    const { left, top } = element.getBoundingClientRect()
    return { x: event.clientX - left, y: event.clientY - top }
  }

  const currentPinch = (): Pinch => {
    const [a, b] = [...touches.values()] as [Point, Point]
    return { center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, distance: Math.hypot(a.x - b.x, a.y - b.y) }
  }

  function handlePointerDown(event: PointerEvent) {
    if (event.pointerType === 'touch') {
      // 3 本目からは無視する
      if (touches.size >= 2 || handlers.ignoresTouch()) return
      if (touches.size === 1 && !handlers.canPinch(event.timeStamp)) return
      touches.set(event.pointerId, local(event))
      if (touches.size === 2) {
        isPinching = true
        handlers.onPinchStart(currentPinch())
      }
    } else if (event.button === 1 && !drag) {
      // マウスの中ボタンで動かす。自動スクロールを始めさせない
      event.preventDefault()
      drag = { id: event.pointerId, at: local(event) }
      element.setPointerCapture(event.pointerId)
    }
  }

  function handlePointerMove(event: PointerEvent) {
    if (drag?.id === event.pointerId) {
      const at = local(event)
      handlers.onPan(at.x - drag.at.x, at.y - drag.at.y)
      drag.at = at
    } else if (touches.has(event.pointerId)) {
      const from = touches.get(event.pointerId)!
      const to = local(event)
      touches.set(event.pointerId, to)
      if (isPinching) handlers.onPinch(currentPinch())
      else if (handlers.isFingerForMoving()) handlers.onPan(to.x - from.x, to.y - from.y)
    }
  }

  function handlePointerEnd(event: PointerEvent) {
    if (drag?.id === event.pointerId) drag = null
    if (!touches.delete(event.pointerId) || !isPinching) return
    isPinching = false
    // 残った 1 本で続けて動かさない。書き始めたと誤解されるのも防ぐ
    touches.clear()
    handlers.onPinchEnd()
  }

  function cancel() {
    touches.clear()
    if (!isPinching) return
    isPinching = false
    handlers.onPinchEnd()
  }

  function handleWheel(event: WheelEvent) {
    event.preventDefault()
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 400 : 1
    const [dx, dy] = [event.deltaX * unit, event.deltaY * unit]
    // トラックパッドの拡大操作は、Ctrl を押したホイールとして届く
    if (event.ctrlKey || event.metaKey) {
      handlers.onZoom(Math.exp(-Math.max(-50, Math.min(50, dy)) * 0.01), local(event))
    } else if (event.shiftKey && dx === 0) {
      handlers.onPan(-dy, 0)
    } else {
      handlers.onPan(-dx, -dy)
    }
  }

  function handleGestureStart(event: Event) {
    event.preventDefault()
    gestureScale = 1
  }

  function handleGestureChange(event: Event) {
    event.preventDefault()
    // iOS では指の操作と同時に届く。二重に拡大しない
    if (touches.size > 0) return
    const { scale, clientX, clientY } = event as SafariGestureEvent
    handlers.onZoom(scale / gestureScale, local({ clientX, clientY }))
    gestureScale = scale
  }

  const abort = new AbortController()
  const { signal } = abort
  element.addEventListener('pointerdown', handlePointerDown, { signal })
  element.addEventListener('pointermove', handlePointerMove, { signal })
  element.addEventListener('pointerup', handlePointerEnd, { signal })
  element.addEventListener('pointercancel', handlePointerEnd, { signal })
  element.addEventListener('wheel', handleWheel, { signal, passive: false })
  element.addEventListener('gesturestart', handleGestureStart, { signal, passive: false })
  element.addEventListener('gesturechange', handleGestureChange, { signal, passive: false })
  return { cancel, dispose: () => abort.abort() }
}
