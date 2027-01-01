import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import type { Plugin } from 'vite'

/** ビルドしたファイルをすべて一覧にして、Service Worker に埋め込む */
export function offline(): Plugin {
  let directory = ''
  return {
    name: 'offline',
    apply: 'build',
    configResolved(config) {
      directory = join(config.root, config.build.outDir)
      if (config.build.outDir.startsWith('/')) directory = config.build.outDir
    },
    async closeBundle() {
      const entries = await readdir(directory, { recursive: true, withFileTypes: true })
      const paths = entries
        .filter((entry) => entry.isFile())
        .map((entry) => relative(directory, join(entry.parentPath, entry.name)).split(sep).join('/'))
        .filter((path) => path !== 'sw.js')
        .sort()
      const files = await Promise.all(
        paths.map(async (path) => {
          const hash = createHash('sha256').update(await readFile(join(directory, path))).digest('base64')
          // ページは、ファイル名の付かない URL で開かれる
          return [path === 'index.html' ? './' : path, `sha256-${hash}`]
        }),
      )
      const version = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12)
      const source = await readFile(new URL('./sw.js', import.meta.url), 'utf8')
      await writeFile(
        join(directory, 'sw.js'),
        source.replace('__VERSION__', () => version).replace('__FILES__', () => JSON.stringify(files)),
      )
    },
  }
}
