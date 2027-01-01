import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { IconButton } from 'often-material-react'
import { Icon } from '../Icon'
import styles from './FullScreenDialog.module.scss'

export type FullScreenDialogProps = {
  title: string
  onClose: () => void
  children: ReactNode
}

/** M3 の full-screen dialog。表示している間だけ置く。フォーカスの囲い込みと Escape はブラウザに任せる */
export function FullScreenDialog({ title, onClose, children }: FullScreenDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={styles.root}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className={styles.header}>
        <IconButton variant="standard" aria-label="閉じる" onClick={onClose}>
          <Icon name="close" />
        </IconButton>
        <h2 id={titleId}>{title}</h2>
      </header>
      <div className={styles.content}>{children}</div>
    </dialog>
  )
}
