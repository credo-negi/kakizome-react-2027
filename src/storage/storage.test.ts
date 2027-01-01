import { describe, expect, it } from 'vitest'
import { SEAL_MASK, type Seal, type Stroke } from '../engine/types'
import { DEFAULT_PAPER } from '../paper/paper'
import { parseArtwork } from './artworkSchema'
import { imageFileName } from './image'

const stroke: Stroke = {
  id: 'a',
  layer: 'main',
  seed: 5,
  brush: { size: 20, angle: 3 },
  ink: { density: 1, load: 0.5, dryness: 0.3, bleed: 0.2 },
  samples: [{ x: 1, y: 2, t: 0, pressure: 0.5, azimuth: 1, altitude: 1 }],
}

const seal: Seal = {
  id: 's', x: 30, y: 300, size: 18, angle: 0.1, shape: 'square', style: 'white', seed: 9, text: '初春',
  mask: new Uint8Array(SEAL_MASK ** 2),
}

describe('parseArtwork', () => {
  it('保存した作品を、そのまま読み戻す', () => {
    const artwork = { engineVersion: 2, paper: { ...DEFAULT_PAPER, id: 'zenshi' as const, seed: 0xffffffff }, strokes: [stroke], seals: [seal], load: 0.4 }
    expect(parseArtwork(structuredClone(artwork))).toEqual(artwork)
  })

  it('描き方の版が違っても、線を捨てない', () => {
    expect(parseArtwork({ engineVersion: 99, paper: DEFAULT_PAPER, strokes: [stroke], load: 1 }).strokes).toEqual([stroke])
  })

  it('壊れた線だけを除く', () => {
    const broken = [
      undefined,
      { ...stroke, samples: [] },
      { ...stroke, samples: [{ ...stroke.samples[0], x: Number.NaN }] },
      { ...stroke, brush: { size: 20 } },
      { ...stroke, seed: 'x' },
    ]
    expect(parseArtwork({ strokes: [...broken, stroke] }).strokes).toEqual([stroke])
  })

  it('印の無い頃の作品も開け、壊れた印だけを除く', () => {
    expect(parseArtwork({ strokes: [stroke] }).seals).toEqual([])
    const broken = [null, { ...seal, mask: new Uint8Array(3) }, { ...seal, x: Number.NaN }, { ...seal, shape: 'star' }, { ...seal, size: 0 }]
    expect(parseArtwork({ strokes: [], seals: [...broken, seal] }).seals).toEqual([seal])
  })

  it.each([null, 3, 'x', {}])('%s からは、白紙を作る', (value) => {
    expect(parseArtwork(value)).toEqual({ engineVersion: 1, paper: DEFAULT_PAPER, strokes: [], seals: [], load: 1 })
  })
})

it('ファイル名に、端末の時刻を桁を揃えて入れる', () => {
  expect(imageFileName(new Date(2027, 0, 2, 9, 5))).toBe('kakizome-20270102-0905.png')
})
