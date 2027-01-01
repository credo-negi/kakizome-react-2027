import { capabilities } from './capabilities'

/** done: 渡した、または利用者がやめた。unavailable: 別の方法を案内すること */
export type ShareResult = 'done' | 'unavailable'

/** OS の共有画面を開く。タップの直後に、できあがった画像で呼ぶこと */
export async function shareImage(file: File): Promise<ShareResult> {
  // 渡せるかどうかは大きさにもよるため、実際の画像で尋ね直す
  if (!capabilities.shareFiles || !navigator.canShare({ files: [file] })) return 'unavailable'
  try {
    // 文章を添えると、画像を捨てて文章だけを受け取るアプリがある
    await navigator.share({ files: [file] })
    return 'done'
  } catch (error) {
    const { name } = error as DOMException
    // 利用者がやめた、または共有画面を既に開いている
    return name === 'AbortError' || name === 'InvalidStateError' ? 'done' : 'unavailable'
  }
}

/** tried: 古い方法で試した。成功したかどうかは分からない */
export type CopyResult = 'copied' | 'tried' | 'unavailable'

export async function copyImage(image: Blob): Promise<CopyResult> {
  if (capabilities.clipboardImage) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ [image.type]: image })])
      return 'copied'
    } catch {
      // 許可されなかったときも、次の方法を試す
    }
  }
  try {
    return (await copyBySelection(image)) ? 'tried' : 'unavailable'
  } catch {
    return 'unavailable'
  }
}

/** 画像を選択した状態で、ブラウザの「コピー」を実行する */
async function copyBySelection(image: Blob): Promise<boolean> {
  const element = new Image()
  // blob: の URL は、貼り付けた先のアプリから読めない
  element.src = await readAsDataUrl(image)
  await element.decode()
  const holder = document.createElement('div')
  holder.contentEditable = 'true'
  holder.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;user-select:text;-webkit-user-select:text'
  holder.append(element)
  const focused = document.activeElement
  // モーダルの外は選択できないため、開いているダイアログの中に置く
  ;(document.querySelector('dialog:modal') ?? document.body).append(holder)
  try {
    const selection = getSelection()
    selection?.removeAllRanges()
    const range = document.createRange()
    range.selectNodeContents(holder)
    selection?.addRange(range)
    return document.execCommand('copy')
  } finally {
    getSelection()?.removeAllRanges()
    holder.remove()
    if (focused instanceof HTMLElement) focused.focus()
  }
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** 保存したデータを消さないよう、ブラウザに頼む。HTTP では頼めない */
export async function requestPersistence(): Promise<void> {
  try {
    await navigator.storage?.persist?.()
  } catch {
    // 断られても、保存そのものはできる
  }
}
