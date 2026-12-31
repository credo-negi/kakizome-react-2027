import type { Size } from '../engine/types'

/** 寸法は mm。出典は docs/PLAN.md の「4. 紙」。産地や学校によって数 mm 異なる */
export const PAPERS = [
  { id: 'hanshi', name: '半紙', width: 242, height: 333 },
  { id: 'yatsugiri', name: '八つ切', width: 175, height: 680 },
  { id: 'tokyo-ko', name: '東京小判', width: 190, height: 680 },
  { id: 'chiba', name: '千葉判', width: 215, height: 830 },
  { id: 'saitama', name: '埼玉判', width: 260, height: 780 },
  { id: 'sanmai', name: '三枚判', width: 240, height: 1000 },
  { id: 'tokyo', name: '東京判', width: 273, height: 1013 },
  { id: 'hansetsu', name: '半切(条幅)', width: 348, height: 1363 },
  { id: 'zenshi', name: '全紙', width: 700, height: 1363 },
  { id: 'shikishi', name: '色紙', width: 242, height: 273 },
  { id: 'tanzaku', name: '短冊', width: 60, height: 363 },
] as const

export type PaperId = (typeof PAPERS)[number]['id']

export function paperSize(id: PaperId, isLandscape: boolean): Size {
  const { width, height } = PAPERS.find((paper) => paper.id === id)!
  return isLandscape ? { width: height, height: width } : { width, height }
}
