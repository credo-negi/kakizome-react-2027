import { Icon } from '../Icon'
import styles from './Snackbar.module.scss'

export type SnackbarProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: string
  actionLabel: string
  onAction: () => void
}

/** 画面の下に出す短い知らせ。置き場所は外側の要素で決める */
export function Snackbar({ open, onOpenChange, children, actionLabel, onAction }: SnackbarProps) {
  return (
    // 出たときに読み上げられるよう、外側は先に置いておく
    <div aria-live="polite" className={styles.region}>
      {open && (
        <div className={styles.bar}>
          <p className={styles.message}>{children}</p>
          <button type="button" className={styles.action} onClick={onAction}>{actionLabel}</button>
          <button type="button" className={styles.close} aria-label="閉じる" onClick={() => onOpenChange(false)}>
            <Icon name="close" />
          </button>
        </div>
      )}
    </div>
  )
}
