import { SEAL_MASK, type Sample, type Seal, type Stroke } from '../engine/types'
import { DEFAULT_PAPER, type Paper } from '../paper/paper'
import { PAPERS } from '../paper/sizes'
import { booleanOf, integerOf, numberOf, objectOf, oneOf } from './parse'

/** 作品の正本。絵はここから作り直せる(docs/brush-engine.md) */
export type Artwork = {
  /** 保存したときの描き方の版。違っていても読み込む。線の見た目がわずかに変わることがある */
  engineVersion: number
  paper: Paper
  strokes: readonly Stroke[]
  seals: readonly Seal[]
  /** 次に書くときの、筆に含まれる墨。0..1 */
  load: number
}

const MAX_SEED = 0xffffffff
const TEXTURES = ['plain', 'hanshi', 'gasen', 'torinoko', 'unryu'] as const

function parsePaper(value: unknown): Paper {
  const saved = objectOf(value)
  const d = DEFAULT_PAPER
  return {
    id: oneOf(saved.id, PAPERS.map(({ id }) => id), d.id),
    landscape: booleanOf(saved.landscape, d.landscape),
    texture: oneOf(saved.texture, TEXTURES, d.texture),
    textureStrength: numberOf(saved.textureStrength, 0, 1, d.textureStrength),
    seed: integerOf(saved.seed, 0, MAX_SEED, d.seed),
  }
}

const areNumbers = (value: unknown, names: readonly string[]): boolean => {
  const object = objectOf(value)
  return names.every((name) => Number.isFinite(object[name]))
}

const SAMPLE_KEYS: readonly (keyof Sample)[] = ['x', 'y', 't', 'pressure', 'azimuth', 'altitude']

/** 欠けた値を補うと違う線になるため、線は「そのまま使える」か「使えない」のどちらかにする */
function isStroke(value: unknown): value is Stroke {
  const { id, layer, seed, brush, ink, samples } = objectOf(value)
  return (
    typeof id === 'string' &&
    (layer === 'main' || layer === 'name') &&
    Number.isInteger(seed) &&
    areNumbers(brush, ['size', 'angle']) &&
    areNumbers(ink, ['density', 'load', 'dryness', 'bleed']) &&
    Array.isArray(samples) &&
    samples.length > 0 &&
    samples.every((sample) => areNumbers(sample, SAMPLE_KEYS))
  )
}

function isSeal(value: unknown): value is Seal {
  const { id, text, shape, style, seed, size, mask } = objectOf(value)
  return (
    typeof id === 'string' &&
    typeof text === 'string' &&
    (shape === 'square' || shape === 'round') &&
    (style === 'white' || style === 'red') &&
    Number.isInteger(seed) &&
    areNumbers(value, ['x', 'y', 'size', 'angle']) &&
    (size as number) > 0 &&
    mask instanceof Uint8Array &&
    mask.length === SEAL_MASK ** 2
  )
}

/** 保存されていた作品を、使える形にする。壊れた線と印だけを除く。印が無かった頃の作品も開ける */
export function parseArtwork(value: unknown): Artwork {
  const { engineVersion, paper, strokes, seals, load } = objectOf(value)
  return {
    engineVersion: integerOf(engineVersion, 1, Number.MAX_SAFE_INTEGER, 1),
    paper: parsePaper(paper),
    strokes: Array.isArray(strokes) ? strokes.filter(isStroke) : [],
    seals: Array.isArray(seals) ? seals.filter(isSeal) : [],
    load: numberOf(load, 0, 1, 1),
  }
}
