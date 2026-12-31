/** 端末・ブラウザで使える機能。HTTP では一部が欠ける(docs/PLAN.md の代替機能の表) */
export type Capabilities = {
  coalescedEvents: boolean
  predictedEvents: boolean
  penAngles: boolean
  shareFiles: boolean
  clipboardImage: boolean
}

type Scope = {
  PointerEvent?: { prototype: object }
  ClipboardItem?: unknown
  navigator?: {
    canShare?: (data: { files: File[] }) => boolean
    clipboard?: { write?: unknown }
  }
}

/** API の有無だけで判定する。URL や isSecureContext では分岐しない */
export function detectCapabilities(scope: Scope): Capabilities {
  const pointer = scope.PointerEvent?.prototype ?? {}
  return {
    coalescedEvents: 'getCoalescedEvents' in pointer,
    predictedEvents: 'getPredictedEvents' in pointer,
    penAngles: 'altitudeAngle' in pointer && 'azimuthAngle' in pointer,
    shareFiles: canSharePng(scope),
    clipboardImage: scope.ClipboardItem !== undefined && !!scope.navigator?.clipboard?.write,
  }
}

/** share があってもファイルは渡せない環境があるため、実際の形式で尋ねる */
function canSharePng({ navigator }: Scope): boolean {
  if (!navigator?.canShare) return false
  try {
    return navigator.canShare({ files: [new File([], 'a.png', { type: 'image/png' })] })
  } catch {
    return false
  }
}

export const capabilities: Capabilities = detectCapabilities(globalThis as Scope)
