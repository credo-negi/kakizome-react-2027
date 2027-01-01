import type { Point } from '../paper/viewport'

export type DragHandlers = {
  /** 動かし始める。今は動かせないときは false を返す */
  onStart: (at: Point) => boolean
  /** 始めた所からのずれ(CSS px) */
  onMove: (dx: number, dy: number) => void
  onEnd: () => void
  onCancel: () => void
}

/** 1 本の指・ペン・マウスで、紙の上のものを動かす */
export class DragInput {
  readonly #handlers: DragHandlers
  readonly #abort = new AbortController()
  #active: { id: number; x: number; y: number } | null = null

  constructor(element: HTMLElement, handlers: DragHandlers) {
    this.#handlers = handlers
    const { signal } = this.#abort
    element.addEventListener('pointerdown', (event) => {
      if (this.#active || event.button !== 0) return
      const { left, top } = element.getBoundingClientRect()
      if (!handlers.onStart({ x: event.clientX - left, y: event.clientY - top })) return
      this.#active = { id: event.pointerId, x: event.clientX, y: event.clientY }
      try {
        element.setPointerCapture(event.pointerId)
      } catch {
        // 合成したイベントでは捕捉できない
      }
    }, { signal })
    element.addEventListener('pointermove', (event) => {
      if (event.pointerId === this.#active?.id) handlers.onMove(event.clientX - this.#active.x, event.clientY - this.#active.y)
    }, { signal })
    element.addEventListener('pointerup', (event) => {
      if (event.pointerId !== this.#active?.id) return
      this.#active = null
      handlers.onEnd()
    }, { signal })
    element.addEventListener('pointercancel', (event) => event.pointerId === this.#active?.id && this.cancel(), { signal })
  }

  /** 2 本目の指が触れたときなど、動かす前に戻す */
  cancel(): void {
    if (!this.#active) return
    this.#active = null
    this.#handlers.onCancel()
  }

  dispose(): void {
    this.#abort.abort()
    this.#active = null
  }
}
