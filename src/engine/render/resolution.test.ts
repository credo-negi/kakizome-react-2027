import { expect, it } from 'vitest'
import { pxPerMm, textureSize } from './resolution'

// docs/PLAN.md の「4. 紙」の表
it.each([
  [242, 333, 8, 1936, 2664],
  [175, 680, 8, 1400, 5440],
  [190, 680, 8, 1520, 5440],
  [215, 830, 8, 1720, 6640],
  [260, 780, 8, 2080, 6240],
  [240, 1000, 8, 1920, 8000],
  [273, 1013, 7.61, 2076, 7705],
  [348, 1363, 5.81, 2021, 7916],
  [700, 1363, 4.1, 2866, 5581],
  [242, 273, 8, 1936, 2184],
  [60, 363, 8, 480, 2904],
])('%i×%i mm の細かさは計画の表と一致する', (width, height, scale, textureWidth, textureHeight) => {
  const size = { width, height }
  expect(pxPerMm(size, 16384)).toBeCloseTo(scale, 2)
  expect(textureSize(size, pxPerMm(size, 16384))).toEqual({ width: textureWidth, height: textureHeight })
})

it('テクスチャの上限が小さい端末では、上限に収める', () => {
  const size = { width: 348, height: 1363 }
  expect(textureSize(size, pxPerMm(size, 4096)).height).toBeLessThanOrEqual(4096)
})
