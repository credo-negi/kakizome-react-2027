import type { IconName } from '../../ui'

export type PanelId = 'brush' | 'ink' | 'paper' | 'more' | 'tehon' | 'seal'

export const PANELS: Record<PanelId, { icon: IconName; label: string; title: string }> = {
  brush: { icon: 'brush', label: '筆', title: '筆' },
  ink: { icon: 'water_drop', label: '墨', title: '墨' },
  paper: { icon: 'description', label: '紙', title: '紙' },
  more: { icon: 'more_horiz', label: 'その他', title: 'その他' },
  tehon: { icon: 'menu_book', label: 'お手本', title: 'お手本' },
  seal: { icon: 'approval', label: '落款', title: '落款' },
}
