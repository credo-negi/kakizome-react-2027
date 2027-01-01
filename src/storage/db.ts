import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Stroke } from '../engine/types'
import type { Artwork } from './artworkSchema'
import type { SavedTehon, TehonSource, TehonView } from './tehonSchema'

export interface KakizomeSchema extends DBSchema {
  /** 書きかけは 1 つだけ。線を 1 画ずつ別に置き、書くたびに全部を書き直さずに済ませる */
  draft: { key: 'current'; value: Omit<Artwork, 'strokes'> & { strokeIds: string[] } }
  strokes: { key: string; value: Stroke }
  /** お手本帳 */
  tehons: { key: string; value: SavedTehon }
  /** 今なぞっているお手本と、その見せ方 */
  tehon: { key: 'source' | 'view'; value: TehonSource | TehonView }
}

export type Database = IDBPDatabase<KakizomeSchema>

const NAME = 'kakizome'
/** 2: お手本を足した */
const VERSION = 2

let connection: Promise<Database> | null = null

function connect(): Promise<Database> {
  const forget = () => {
    if (connection === opening) connection = null
  }
  const opening = openDB<KakizomeSchema>(NAME, VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('draft')
        db.createObjectStore('strokes', { keyPath: 'id' })
      }
      if (oldVersion < 2) {
        db.createObjectStore('tehons', { keyPath: 'id' })
        db.createObjectStore('tehon')
      }
    },
    // 別のタブが新しい版を開こうとしたら譲る
    blocking(_current, _blocked, event) {
      ;(event.target as IDBDatabase).close()
      forget()
    },
    // 裏に回っている間に、ブラウザが接続を切ることがある
    terminated: forget,
  })
  opening.catch(forget)
  return opening
}

/** 切れた接続をつかんでいたら、1 度だけつなぎ直す */
export async function withDatabase<T>(action: (db: Database) => Promise<T>): Promise<T> {
  try {
    return await action(await (connection ??= connect()))
  } catch {
    connection = null
    return action(await (connection ??= connect()))
  }
}
