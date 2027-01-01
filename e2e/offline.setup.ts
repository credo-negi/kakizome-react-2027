import { execFileSync } from 'node:child_process'
import { test } from '@playwright/test'
import { OFFLINE_BUILD } from './offlineBuild.ts'

// Vite は同時に 2 つビルドできないので、先に 1 回だけ作り、各テストは写しを使う
test('本番用のファイルを作る', () => {
  execFileSync('npx', ['vite', 'build', '--outDir', OFFLINE_BUILD, '--emptyOutDir', '--logLevel', 'error'])
})
