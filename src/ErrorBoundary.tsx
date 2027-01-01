import { Component, type ReactNode } from 'react'
import { useAutosave } from './state/autosave'
import { clearDraft } from './storage/draft'
import { Button } from './ui'

type State = { hasFailed: boolean; cannotClear: boolean }

/** 思わぬ失敗で画面が真っ白になるのを防ぐ。書きかけが原因でも、開けないままにしない */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { hasFailed: false, cannotClear: false }

  static getDerivedStateFromError(): Partial<State> {
    return { hasFailed: true }
  }

  async startOver() {
    if (!confirm('書きかけの字を消して、白紙で開き直しますか?')) return
    try {
      await clearDraft()
      location.reload()
    } catch {
      this.setState({ cannotClear: true })
    }
  }

  override render() {
    if (!this.state.hasFailed) return this.props.children
    return (
      <main role="alert" style={{ maxWidth: 400, margin: 'auto', padding: 24 }}>
        <h1 style={{ fontSize: 24 }}>表示できませんでした</h1>
        <p>
          開き直すと直ることがあります。
          {useAutosave.getState().isWorking
            ? '書きかけの字は、この端末に残っています。'
            : '書きかけの字は、この端末に残せていない可能性があります。'}
        </p>
        <p><Button onClick={() => location.reload()}>開き直す</Button></p>
        <p>何度開き直しても同じときは、書きかけの字が原因かもしれません。</p>
        <p><Button variant="outlined" onClick={() => void this.startOver()}>白紙で開き直す</Button></p>
        {this.state.cannotClear && (
          <p>書きかけを消せませんでした。ブラウザの設定から、このサイトのデータを消してください。</p>
        )}
      </main>
    )
  }
}
