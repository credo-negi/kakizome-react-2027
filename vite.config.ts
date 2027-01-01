import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { qrcode } from 'vite-plugin-qrcode'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { offline } from './pwa/plugin.ts'

/** VPN の宛先を除く。スマホから届かない QR コードを読み取ってしまうのを防ぐ */
function isReachableFromLan(url: string): boolean {
  const { hostname } = new URL(url)
  return !Object.entries(networkInterfaces()).some(
    ([name, addresses]) =>
      /^(utun|tun|tap|ppp|wg)/.test(name) && addresses?.some(({ address }) => address === hostname),
  )
}

const LICENSES = 'licenses.txt'

/** npm の依存のライセンス一覧に、vendor/ に組み込まれたものを足す。公開するファイルに必ず添える */
function vendorNotices(): Plugin {
  return {
    name: 'vendor-notices',
    apply: 'build',
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const asset = bundle[LICENSES]
        if (asset?.type !== 'asset') throw new Error('ライセンスの一覧が作られていません')
        // 先頭の BOM は、文字コードを伝えないサーバーでも日本語を正しく表示させるため
        asset.source = `\uFEFF${String(asset.source)}\n\n${await readFile('THIRD_PARTY_NOTICES.md', 'utf8')}`
      },
    },
  }
}

export default defineConfig(({ mode }) => {
  // lan: HTTPS。lan-http: HTTP で使えない API の代替機能を確かめるためのモード
  const isLan = mode === 'lan' || mode === 'lan-http'
  return {
    // 公開先のどのパスに置いても動くようにする
    base: './',
    build: { license: { fileName: LICENSES } },
    plugins: [react(), vendorNotices(), offline(), mode === 'lan' && basicSsl(), isLan && qrcode({ filter: isReachableFromLan })],
    // 開発サーバーを動かしたまま e2e を走らせられるよう、キャッシュと起動ロックを分ける
    cacheDir: process.env.KAKIZOME_CACHE_DIR ?? 'node_modules/.vite',
    server: { host: isLan },
    test: { css: true, include: ['src/**/*.test.ts'] },
  }
})
