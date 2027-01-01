import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Stroke } from '../engine/types'
import { parseArtwork, type Artwork } from './artworkSchema'

/** 書きかけは 1 つだけ。線を 1 画ずつ別に置き、書くたびに全部を書き直さずに済ませる */
interface DraftSchema extends DBSchema {
  draft: { key: 'current'; value: Omit<Artwork, 'strokes'> & { strokeIds: string[] } }
  strokes: { key: string; value: Stroke }
}

const NAME = 'kakizome'
const VERSION = 1

let connection: Promise<IDBPDatabase<DraftSchema>> | null = null

function connect(): Promise<IDBPDatabase<DraftSchema>> {
  const forget = () => {
    if (connection === opening) connection = null
  }
  const opening = openDB<DraftSchema>(NAME, VERSION, {
    upgrade(db) {
      db.createObjectStore('draft')
      db.createObjectStore('strokes', { keyPath: 'id' })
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
async function withDatabase<T>(action: (db: IDBPDatabase<DraftSchema>) => Promise<T>): Promise<T> {
  try {
    return await action(await (connection ??= connect()))
  } catch {
    connection = null
    return action(await (connection ??= connect()))
  }
}

export function loadDraft(): Promise<Artwork | null> {
  return withDatabase(async (db) => {
    const tx = db.transaction(['draft', 'strokes'])
    const [draft, strokes] = await Promise.all([tx.objectStore('draft').get('current'), tx.objectStore('strokes').getAll()])
    if (!draft) return null
    known = new Set(strokes.map(({ id }) => id))
    const byId = new Map(strokes.map((stroke) => [stroke.id, stroke]))
    return parseArtwork({ ...draft, strokes: draft.strokeIds.map((id) => byId.get(id)) })
  })
}

/** この画面が保存した、または読み込んだ線 */
let known = new Set<string>()

/** 途中で閉じられても、前の状態か新しい状態のどちらかになる */
export function saveDraft({ strokes, ...rest }: Artwork): Promise<void> {
  const wanted = new Map(strokes.map((stroke) => [stroke.id, stroke]))
  return withDatabase(async (db) => {
    // 変更の直後に閉じられても間に合うよう、読み取りを挟まずに書き込みを出し切る
    const tx = db.transaction(['draft', 'strokes'], 'readwrite')
    const store = tx.objectStore('strokes')
    const writes: Promise<unknown>[] = [tx.objectStore('draft').put({ ...rest, strokeIds: [...wanted.keys()] }, 'current')]
    for (const [id, stroke] of wanted) if (!known.has(id)) writes.push(store.put(stroke))
    for (const id of known) if (!wanted.has(id)) writes.push(store.delete(id))
    tx.commit()
    await Promise.all([...writes, tx.done])
    known = new Set(wanted.keys())
    await reconcile(db, wanted)
  })
}

/** 書きかけを消す。保存する場所がいっぱいでも消せるよう、置き場所ごと無くす */
export async function clearDraft(): Promise<void> {
  const db = await connection?.catch(() => null)
  db?.close()
  connection = null
  known = new Set()
  await deleteDB(NAME)
}

/** 別のタブが消した線を戻し、残していった線を片付ける。最後に保存したタブの内容が残る */
async function reconcile(db: IDBPDatabase<DraftSchema>, wanted: ReadonlyMap<string, Stroke>): Promise<void> {
  const tx = db.transaction('strokes', 'readwrite')
  const stored = new Set(await tx.store.getAllKeys())
  const missing = [...wanted].filter(([id]) => !stored.has(id))
  const extra = [...stored].filter((id) => !wanted.has(id))
  await Promise.all([...missing.map(([, stroke]) => tx.store.put(stroke)), ...extra.map((id) => tx.store.delete(id)), tx.done])
}
