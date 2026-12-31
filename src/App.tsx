import { lazy, Suspense } from 'react'
import { Shell } from './features/shell/Shell'

// 開発用の画面は、使うときだけ読み込む
const DebugPage = lazy(() => import('./features/debug/DebugPage'))
const GalleryPage = lazy(() => import('./features/gallery/GalleryPage'))

const query = new URLSearchParams(location.search)

export function App() {
  if (query.has('debug')) return <Suspense><DebugPage /></Suspense>
  if (query.has('gallery')) return <Suspense><GalleryPage /></Suspense>
  return <Shell />
}
