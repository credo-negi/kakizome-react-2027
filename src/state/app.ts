import { create } from 'zustand'
import { startOffline, watchInstall } from '../platform'

type AppStore = {
  /** 圏外でも開ける */
  isOfflineReady: boolean
  /** 新しい版に切り替えて開き直す。無ければ null */
  update: (() => void) | null
  /** インストールの画面を出す。ブラウザが用意していなければ null */
  install: (() => void) | null
}

/** アプリそのものの状態 */
export const useApp = create<AppStore>(() => ({ isOfflineReady: false, update: null, install: null }))

export function startApp(): void {
  watchInstall((install) => useApp.setState({ install }))
  // 開発サーバーでは、古いファイルが残って変更が見えなくなるため使わない
  if (!import.meta.env.PROD) return
  void startOffline({
    onReady: () => useApp.setState({ isOfflineReady: true }),
    onUpdate: (update) => useApp.setState({ update }),
  })
}
