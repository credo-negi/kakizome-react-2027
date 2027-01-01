/**
 * 紙の上で、ブラウザ自身のタッチの動作を始めさせない。
 *
 * iPad では、ペン先の震えで短い線が続くとダブルタップとみなされ、紙が user-select: none でも、
 * 近くのボタンなどの文字が選ばれることがある。touch-action では止まらない。
 * React の props では passive: false を指定できないため、直接登録する。Pointer Events は止まらない。
 */
export function suppressNativeTouch(element: HTMLElement): () => void {
  const abort = new AbortController()
  const options = { signal: abort.signal, passive: false }
  const prevent = (event: Event) => {
    if (event.cancelable) event.preventDefault()
  }
  element.addEventListener('touchstart', (event) => {
    prevent(event)
    // 標準の動作を止めると入力欄からフォーカスが外れず、画面のキーボードが残る
    const focused = document.activeElement
    if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) focused.blur()
    const selection = getSelection()
    if (selection && !selection.isCollapsed) selection.removeAllRanges()
  }, options)
  for (const type of ['touchmove', 'touchend', 'selectstart', 'dblclick']) element.addEventListener(type, prevent, options)
  return () => abort.abort()
}
