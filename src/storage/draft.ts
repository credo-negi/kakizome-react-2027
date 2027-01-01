import type { Stroke } from '../engine/types'
import { parseArtwork, type Artwork } from './artworkSchema'
import { withDatabase, type Database } from './db'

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

/** 書きかけと、今のお手本を消す。お手本帳は残す */
export function clearDraft(): Promise<void> {
  return withDatabase(async (db) => {
    const tx = db.transaction(['draft', 'strokes', 'tehon'], 'readwrite')
    await Promise.all([
      tx.objectStore('draft').clear(),
      tx.objectStore('strokes').clear(),
      tx.objectStore('tehon').clear(),
      tx.done,
    ])
    known = new Set()
  })
}

/** 別のタブが消した線を戻し、残していった線を片付ける。最後に保存したタブの内容が残る */
async function reconcile(db: Database, wanted: ReadonlyMap<string, Stroke>): Promise<void> {
  const tx = db.transaction('strokes', 'readwrite')
  const stored = new Set(await tx.store.getAllKeys())
  const missing = [...wanted].filter(([id]) => !stored.has(id))
  const extra = [...stored].filter((id) => !wanted.has(id))
  await Promise.all([...missing.map(([, stroke]) => tx.store.put(stroke)), ...extra.map((id) => tx.store.delete(id)), tx.done])
}
