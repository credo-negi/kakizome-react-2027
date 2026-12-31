import { networkInterfaces } from 'node:os'
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { qrcode } from 'vite-plugin-qrcode'
import { defineConfig } from 'vitest/config'

/** VPN の宛先を除く。スマホから届かない QR コードを読み取ってしまうのを防ぐ */
function isReachableFromLan(url: string): boolean {
  const { hostname } = new URL(url)
  return !Object.entries(networkInterfaces()).some(
    ([name, addresses]) =>
      /^(utun|tun|tap|ppp|wg)/.test(name) && addresses?.some(({ address }) => address === hostname),
  )
}

export default defineConfig(({ mode }) => {
  // lan: HTTPS。lan-http: HTTP で使えない API の代替機能を確かめるためのモード
  const isLan = mode === 'lan' || mode === 'lan-http'
  return {
    plugins: [react(), mode === 'lan' && basicSsl(), isLan && qrcode({ filter: isReachableFromLan })],
    // 開発サーバーを動かしたまま e2e を走らせられるよう、キャッシュと起動ロックを分ける
    cacheDir: process.env.KAKIZOME_CACHE_DIR ?? 'node_modules/.vite',
    server: { host: isLan },
    test: { css: true, include: ['src/**/*.test.ts'] },
  }
})
