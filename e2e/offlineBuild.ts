import { join } from 'node:path'

/** 圏外のテストで使う、本番用のファイルの置き場所 */
export const OFFLINE_BUILD = join(import.meta.dirname, '../test-results/offline-build')
