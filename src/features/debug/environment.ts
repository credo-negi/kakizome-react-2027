import { capabilities } from '../../platform'

export type EnvironmentRow = { label: string; value: string; ok?: boolean }

function has(label: string, ok: boolean): EnvironmentRow {
  return { label, value: ok ? '使える' : '使えない', ok }
}

export function readEnvironment(): EnvironmentRow[] {
  const gl = document.createElement('canvas').getContext('webgl2')
  const maxTexture = gl ? String(gl.getParameter(gl.MAX_TEXTURE_SIZE)) : 'なし'
  // コンテキストの数には上限があるため、調べ終えたらすぐ手放す
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return [
    { label: '安全な接続(HTTPS)', value: isSecureContext ? 'はい' : 'いいえ', ok: isSecureContext },
    has('coalesced events', capabilities.coalescedEvents),
    has('predicted events', capabilities.predictedEvents),
    has('傾きの角度', capabilities.penAngles),
    has('画像の共有', capabilities.shareFiles),
    has('画像のコピー', capabilities.clipboardImage),
    has('WebGL2', gl !== null),
    { label: 'テクスチャの最大寸法', value: maxTexture },
    { label: '画面', value: `${innerWidth} × ${innerHeight} / 画素比 ${devicePixelRatio}` },
    { label: 'ブラウザ', value: navigator.userAgent },
  ]
}
