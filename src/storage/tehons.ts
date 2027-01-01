import { withDatabase } from './db'
import { parseSavedTehon, parseTehonSource, parseTehonView, type SavedTehon, type TehonSource, type TehonView } from './tehonSchema'

/** 新しいものから順に返す */
export function listTehons(): Promise<SavedTehon[]> {
  return withDatabase(async (db) => {
    const saved = (await db.getAll('tehons')).map(parseSavedTehon).filter((tehon) => tehon !== null)
    return saved.sort((a, b) => b.savedAt - a.savedAt)
  })
}

export function addTehon(tehon: SavedTehon): Promise<void> {
  return withDatabase(async (db) => void (await db.put('tehons', tehon)))
}

export function deleteTehon(id: string): Promise<void> {
  return withDatabase((db) => db.delete('tehons', id))
}

export function loadCurrentTehon(): Promise<{ source: TehonSource | null; view: TehonView }> {
  return withDatabase(async (db) => {
    const tx = db.transaction('tehon')
    const [source, view] = await Promise.all([tx.store.get('source'), tx.store.get('view')])
    return { source: parseTehonSource(source), view: parseTehonView(view) }
  })
}

/** source は undefined なら変えない。画像は大きいので、見せ方だけを変えたときに書き直さない */
export function saveCurrentTehon(view: TehonView, source?: TehonSource | null): Promise<void> {
  return withDatabase(async (db) => {
    const tx = db.transaction('tehon', 'readwrite')
    const writes: Promise<unknown>[] = [tx.store.put(view, 'view')]
    if (source) writes.push(tx.store.put(source, 'source'))
    if (source === null) writes.push(tx.store.delete('source'))
    await Promise.all([...writes, tx.done])
  })
}
