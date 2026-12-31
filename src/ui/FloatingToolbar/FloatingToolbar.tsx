import { useLayoutEffect, useRef, type ComponentPropsWithoutRef, type KeyboardEvent, type ReactNode } from 'react'
import { Icon, type IconName } from '../Icon'
import styles from './FloatingToolbar.module.scss'

export type FloatingToolbarProps = {
  'aria-label': string
  orientation?: 'horizontal' | 'vertical'
  children: ReactNode
}

/**
 * M3 Expressive の Floating toolbar。寸法は androidx の FloatingToolbarTokens に従う。
 * Tab で入るのは 1 か所だけにし、中は矢印キーで移動する(WAI-ARIA の toolbar)。
 */
export function FloatingToolbar({ 'aria-label': label, orientation = 'horizontal', children }: FloatingToolbarProps) {
  const ref = useRef<HTMLDivElement>(null)
  const current = useRef<HTMLButtonElement | null>(null)

  const enabledButtons = () => [...ref.current!.querySelectorAll<HTMLButtonElement>('button:enabled')]

  function setCurrent(button: HTMLButtonElement | undefined) {
    current.current = button ?? null
    for (const each of enabledButtons()) each.tabIndex = each === button ? 0 : -1
  }

  // 押せなくなったボタンに Tab の入り口が残らないよう、描画のたびに確かめる
  useLayoutEffect(() => {
    const buttons = enabledButtons()
    setCurrent(buttons.find((button) => button === current.current) ?? buttons[0])
  })

  function handleKeyDown(event: KeyboardEvent) {
    const buttons = enabledButtons()
    const index = buttons.indexOf(event.target as HTMLButtonElement)
    if (index < 0) return
    const [previous, next] = orientation === 'horizontal' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
    const target = {
      [previous]: buttons.at(index - 1),
      [next]: buttons[(index + 1) % buttons.length],
      Home: buttons[0],
      End: buttons.at(-1),
    }[event.key]
    if (!target) return
    event.preventDefault()
    target.focus()
  }

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={label}
      aria-orientation={orientation}
      className={styles.toolbar}
      onKeyDown={handleKeyDown}
      onFocus={(event) => event.target instanceof HTMLButtonElement && setCurrent(event.target)}
    >
      {children}
    </div>
  )
}

export type ToolbarButtonProps = Omit<ComponentPropsWithoutRef<'button'>, 'children' | 'className' | 'style' | 'type'> & {
  icon: IconName
  label: string
  /** 開いている、または選ばれている */
  active?: boolean
}

export function ToolbarButton({ icon, label, active = false, ...rest }: ToolbarButtonProps) {
  return (
    <button {...rest} type="button" className={styles.button} data-active={active}>
      <Icon name={icon} filled={active} />
      <span className={styles.label}>{label}</span>
    </button>
  )
}
