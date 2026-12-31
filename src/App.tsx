import styles from './App.module.scss'
import { DebugPage } from './features/debug/DebugPage'
import { Button, ThemeProvider } from './ui'

const isDebug = new URLSearchParams(location.search).has('debug')

export function App() {
  return (
    // variant を省くと primary が青になる(docs/PLAN.md の配色)
    <ThemeProvider seedColor="#9F353A" variant="content">
      <div className={styles.app}>{isDebug ? <DebugPage /> : <Home />}</div>
    </ThemeProvider>
  )
}

function Home() {
  return (
    <main className={styles.home}>
      <h1>書き初め</h1>
      <p>準備中です。</p>
      <Button href="?debug">この端末でできることを調べる</Button>
    </main>
  )
}
