import { describe, expect, it } from 'vitest'
import { nameArea, sealArea, sealPlace } from './signature'
import { PAPERS, paperSize } from './sizes'

describe.each(PAPERS.flatMap(({ id }) => [false, true].map((landscape) => [id, landscape] as const)))('%s 横向き %s', (id, landscape) => {
  const size = paperSize(id, landscape)

  it('名前の欄と印が、紙の左下に収まる', () => {
    const area = nameArea(size)
    expect(area.x).toBe(0)
    expect(area.y).toBeGreaterThanOrEqual(0)
    expect(area.y + area.height).toBeCloseTo(size.height)
    expect(area.width).toBeLessThanOrEqual(size.width)
    for (const seals of [[], [{ y: 0, size: 10 }]]) {
      const seal = sealPlace(size, seals)
      expect(seal.x - seal.size / 2).toBeGreaterThanOrEqual(0)
      expect(seal.y + seal.size / 2).toBeLessThan(size.height)
      expect(seal.y - seal.size / 2).toBeGreaterThan(0)
      const around = sealArea(size, seal)
      expect(around.x).toBeGreaterThanOrEqual(0)
      expect(around.y + around.height).toBeLessThanOrEqual(size.height + 1e-6)
    }
  })
})
