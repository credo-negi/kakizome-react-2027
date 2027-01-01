/** しばらく開いたままのとき、新しい版を探す間隔 */
const CHECK_INTERVAL_MS = 60 * 60 * 1000
const FONT_ORIGINS = ['https://fonts.googleapis.com/', 'https://fonts.gstatic.com/']

export type OfflineHandlers = {
  /** 圏外でも開けるようになった */
  onReady: () => void
  /** 新しい版の用意ができた。update を呼ぶと、切り替えて開き直す */
  onUpdate: (update: () => void) => void
}

/** 圏外でも使えるようにする。HTTP では Service Worker が無いため、何もしない */
export async function startOffline({ onReady, onUpdate }: OfflineHandlers): Promise<void> {
  const container = navigator.serviceWorker as ServiceWorkerContainer | undefined
  if (!container) return
  try {
    const registration = await container.register(new URL('sw.js', document.baseURI), { updateViaCache: 'none' })

    const offer = () => {
      const { waiting } = registration
      // 前の版が動いていなければ、初めて入れたところ
      if (!waiting || !registration.active) return
      onUpdate(() => {
        container.addEventListener('controllerchange', () => location.reload(), { once: true })
        waiting.postMessage({ type: 'update' })
      })
    }
    offer()
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', offer)
    })

    let checkedAt = Date.now()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || Date.now() - checkedAt < CHECK_INTERVAL_MS) return
      checkedAt = Date.now()
      registration.update().catch(() => {})
    })

    const { active } = await container.ready
    onReady()
    // この仕組みが動く前に読んだ書体や、ブラウザが通してくれなかった書体も残す
    new PerformanceObserver((list) => {
      const urls = list.getEntries().map(({ name }) => name).filter((url) => FONT_ORIGINS.some((origin) => url.startsWith(origin)))
      const worker = container.controller ?? active
      if (urls.length > 0) worker?.postMessage({ type: 'fonts', urls })
    }).observe({ type: 'resource', buffered: true })
  } catch {
    // 保存領域が使えない設定など。つながっている間はふつうに使える
  }
}

type InstallPromptEvent = Event & { prompt: () => Promise<unknown> }

/** ブラウザが用意したインストールの画面を、後から出せるようにする。用意が無いブラウザでは呼ばれない */
export function watchInstall(onChange: (install: (() => void) | null) => void): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    onChange(() => {
      // 1 度しか出せない
      onChange(null)
      void (event as InstallPromptEvent).prompt()
    })
  })
  window.addEventListener('appinstalled', () => onChange(null))
}

/** ホーム画面などから、アプリとして開いているか */
export const isInstalled = (): boolean =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
