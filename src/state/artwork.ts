import { create } from 'zustand'
import { loadAfter } from '../engine/brush/BrushTip'
import { INK_MODEL } from '../engine/brush/ink'
import type { Seal, Stroke } from '../engine/types'
import { useSettings } from './settings'

/** 取り消しの 1 回分 */
export type Step =
  | { kind: 'stroke'; stroke: Stroke }
  /** key が同じ変更が続いたら、まとめて 1 回で取り消す */
  | { kind: 'seals'; before: readonly Seal[]; after: readonly Seal[]; key?: string }

type ArtworkStore = {
  strokes: readonly Stroke[]
  /** 押した印。後のものほど上に重なる */
  seals: readonly Seal[]
  past: readonly Step[]
  /** 取り消した分。新しく書くと消える */
  undone: readonly Step[]
  /** 次に書くときの、大筆に含まれる墨。0..1 */
  load: number
  add: (stroke: Stroke) => void
  /** 印を足す・動かす・消す */
  setSeals: (seals: readonly Seal[], key?: string) => void
  updateSeal: (id: string, changes: Partial<Pick<Seal, 'x' | 'y' | 'size' | 'angle'>>, key?: string) => void
  /** 取り消した内容を返す */
  undo: () => Step | null
  redo: () => Step | null
  clear: () => void
  /** 保存してあった作品を開く */
  open: (artwork: { strokes: readonly Stroke[]; seals: readonly Seal[]; load: number }) => void
  /** 墨をつける */
  reload: () => void
}

/** 1 画を書き終えた後に、筆に残る墨。名前用の小筆は別の筆なので、大筆の墨は減らない */
function nextLoad(stroke: Stroke, load: number): number {
  if (stroke.layer === 'name') return load
  const rest = loadAfter(stroke)
  return useSettings.getState().manualInk ? rest : Math.min(1, rest + INK_MODEL.reload)
}

/** 名前用の小筆に含まれる墨。いつも 1 画ごとに少しずつ戻る */
export function nameLoad(strokes: readonly Stroke[]): number {
  const last = strokes.findLast(({ layer }) => layer === 'name')
  return last ? Math.min(1, loadAfter(last) + INK_MODEL.reload) : 1
}

const EMPTY = { strokes: [], seals: [], past: [], undone: [], load: 1 }

/** 書いている作品の線と印。紙は state/paper.ts にある */
export const useArtwork = create<ArtworkStore>((set, get) => ({
  ...EMPTY,
  add: (stroke) =>
    set(({ strokes, past, load }) => ({
      strokes: [...strokes, stroke],
      past: [...past, { kind: 'stroke', stroke }],
      undone: [],
      load: nextLoad(stroke, load),
    })),
  setSeals: (seals, key) =>
    set(({ seals: before, past, undone }) => {
      const last = past.at(-1)
      const isSame = key !== undefined && undone.length === 0 && last?.kind === 'seals' && last.key === key
      const step: Step = { kind: 'seals', before: isSame ? last.before : before, after: seals, key }
      return { seals, past: [...(isSame ? past.slice(0, -1) : past), step], undone: [] }
    }),
  updateSeal: (id, changes, key) =>
    get().setSeals(get().seals.map((seal) => (seal.id === id ? { ...seal, ...changes } : seal)), key),
  undo: () => {
    const { strokes, past, undone, load } = get()
    const step = past.at(-1)
    if (!step) return null
    const history = { past: past.slice(0, -1), undone: [...undone, step] }
    if (step.kind === 'seals') set({ ...history, seals: step.before })
    // 墨の量も、その 1 画を書く前に戻す
    else set({ ...history, strokes: strokes.slice(0, -1), load: step.stroke.layer === 'name' ? load : step.stroke.ink.load })
    return step
  },
  redo: () => {
    const { strokes, past, undone, load } = get()
    const step = undone.at(-1)
    if (!step) return null
    const history = { past: [...past, step], undone: undone.slice(0, -1) }
    if (step.kind === 'seals') set({ ...history, seals: step.after })
    else set({ ...history, strokes: [...strokes, step.stroke], load: nextLoad(step.stroke, load) })
    return step
  },
  clear: () => set(EMPTY),
  open: ({ strokes, seals, load }) =>
    set({
      strokes,
      seals,
      load,
      undone: [],
      // 順序は残していないので、字を書いてから、まとめて印を押したことにする
      past: [
        ...strokes.map((stroke): Step => ({ kind: 'stroke', stroke })),
        ...(seals.length > 0 ? [{ kind: 'seals', before: [], after: seals } satisfies Step] : []),
      ],
    }),
  reload: () => set({ load: 1 }),
}))
