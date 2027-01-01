/* global self, caches, fetch, btoa, URL, Request, Response */
/**
 * オフラインで使うための Service Worker。ビルドのときに、版とファイルの一覧を埋め込む(pwa/plugin.ts)。
 *
 * 1 つの版のファイルは必ずひとまとめにして使う。新しい版は裏で用意し、利用者が「更新」を押すまで待つ。
 */
const VERSION = '__VERSION__'
/** [パス, 中身の検査値] の一覧 */
const FILES = __FILES__

// 同じドメインに置いた別のアプリの保存領域に触れないよう、置き場所を名前に入れる
const PREFIX = `kakizome:${new URL('./', self.location.href).pathname}:`
const APP = `${PREFIX}app:${VERSION}`
const FONTS = `${PREFIX}fonts`
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com']

const isFont = (url) => FONT_HOSTS.includes(new URL(url).hostname)

self.addEventListener('install', (event) => {
  // 配信の途中で新旧のファイルが混ざったら、検査値が合わずに失敗し、次の機会にやり直す
  const requests = FILES.map(([path, integrity]) => new Request(path, { cache: 'reload', integrity }))
  event.waitUntil(caches.open(APP).then((cache) => cache.addAll(requests)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== APP && name !== FONTS)
      await Promise.all(old.map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'update') self.skipWaiting()
  // 初めて開いたときなど、ここを通らずに読まれた書体を、後から受け取って残す
  if (event.data?.type === 'fonts') {
    event.waitUntil(Promise.allSettled(event.data.urls.filter(isFont).map((url) => fromFonts(url))))
  }
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  if (isFont(request.url)) event.respondWith(fromFonts(request.url).then(embedFonts))
  else if (request.url.startsWith(new URL('./', self.location.href).href)) event.respondWith(fromApp(request))
})

async function fromApp(request) {
  const cache = await caches.open(APP)
  // ?debug などが付いていても、同じページを返す
  return (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) ?? fetch(request)
}

/** 書体は同じ URL なら中身が変わらない。一度読んだものを使い続ける */
async function fromFonts(url) {
  const cache = await caches.open(FONTS)
  const saved = await cache.match(url, { ignoreVary: true })
  if (saved) return saved
  const response = await fetch(url, { mode: 'cors', credentials: 'omit' })
  if (response.ok) await cache.put(url, response.clone()).catch(() => {})
  return response
}

/**
 * 残してある書体を、CSS の中に埋め込む。
 * Safari は、別のドメインの CSS が指す書体を Service Worker に通さず、圏外で読めないため
 */
async function embedFonts(response) {
  if (!response.ok || !response.headers.get('content-type')?.startsWith('text/css')) return response
  const cache = await caches.open(FONTS)
  let css = await response.text()
  for (const url of new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"]+/g))) {
    const font = await cache.match(url, { ignoreVary: true })
    if (font) css = css.replaceAll(url, await toDataUrl(font))
  }
  return new Response(css, { headers: { 'content-type': 'text/css; charset=utf-8' } })
}

async function toDataUrl(response) {
  const bytes = new Uint8Array(await response.arrayBuffer())
  let binary = ''
  // 引数の数に上限があるため、分けて変換する
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:font/woff2;base64,${btoa(binary)}`
}
