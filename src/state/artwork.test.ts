import { beforeEach, describe, expect, it } from 'vitest'
import { SEAL_MASK, type Seal, type Stroke } from '../engine/types'
import { nameLoad, useArtwork } from './artwork'

const stroke = (id: string, layer: Stroke['layer'] = 'main'): Stroke => ({
  id,
  layer,
  seed: 1,
  brush: { size: 20, angle: 3 },
  ink: { density: 1, load: 0.8, dryness: 0.3, bleed: 0.2 },
  samples: [0, 1, 2, 3].map((i) => ({ x: i * 150, y: 0, t: i * 200, pressure: 0.6, azimuth: 1, altitude: 1 })),
})
const seal = (id: string): Seal => ({
  id, x: 10, y: 10, size: 18, angle: 0, shape: 'round', style: 'red', seed: 1, text: '春', mask: new Uint8Array(SEAL_MASK ** 2),
})
const now = () => useArtwork.getState()

describe('取り消しとやり直し', () => {
  beforeEach(() => now().clear())

  it('線と印を、行った順の逆に戻す', () => {
    now().add(stroke('a'))
    now().setSeals([seal('s')])
    now().add(stroke('b'))
    expect(now().undo()?.kind).toBe('stroke')
    expect(now().undo()?.kind).toBe('seals')
    expect(now().seals).toEqual([])
    expect(now().strokes.map(({ id }) => id)).toEqual(['a'])
    now().redo()
    now().redo()
    expect(now().seals).toHaveLength(1)
    expect(now().strokes.map(({ id }) => id)).toEqual(['a', 'b'])
    expect(now().redo()).toBeNull()
  })

  it('続けて回した分はまとめて戻し、別の操作は分ける', () => {
    now().setSeals([seal('s')])
    now().updateSeal('s', { angle: 0.1 }, 's:angle')
    now().updateSeal('s', { angle: 0.2 }, 's:angle')
    now().updateSeal('s', { size: 20 }, 's:size')
    now().undo()
    expect(now().seals[0]).toMatchObject({ angle: 0.2, size: 18 })
    now().undo()
    expect(now().seals[0]!.angle).toBe(0)
  })

  it('保存した作品を開いた後も、印、線の順に戻せる', () => {
    now().open({ strokes: [stroke('a')], seals: [seal('s')], load: 0.5 })
    now().undo()
    expect([now().seals.length, now().strokes.length]).toEqual([0, 1])
    now().undo()
    expect(now().strokes).toEqual([])
    expect(now().undo()).toBeNull()
  })

  it('名前を書いても、大筆の墨は減らない', () => {
    now().add(stroke('a'))
    const { load } = now()
    now().add(stroke('n', 'name'))
    expect(now().load).toBe(load)
    now().undo()
    expect(now().load).toBe(load)
    expect(nameLoad([])).toBe(1)
    expect(nameLoad([stroke('n', 'name')])).toBeLessThan(1)
  })
})
