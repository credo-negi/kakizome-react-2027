import { useState } from 'react'
import styles from './DebugPage.module.scss'
import { readEnvironment } from './environment'
import { PointerProbe } from './PointerProbe'

export default function DebugPage() {
  const [environment] = useState(readEnvironment)
  return (
    <main className={styles.page}>
      <h1>端末の診断</h1>
      <h2>書いてみる</h2>
      <PointerProbe />
      <h2>使える機能</h2>
      <dl className={styles.table} data-testid="environment">
        {environment.map(({ label, value, ok }) => (
          <div key={label} data-ok={ok}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </main>
  )
}
