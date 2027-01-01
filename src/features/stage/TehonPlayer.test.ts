import { describe, expect, it } from 'vitest'
import { dabsOf } from '../../engine/brush/BrushTip'
import { HANDS } from '../../engine/fixtures/hands'
import type { Dab } from '../../engine/types'
import { handStroke } from '../../input/handStroke'
import { TehonPlayer } from './TehonPlayer'

const strokes = [HANDS.横画, HANDS.縦画].map((hand, seed) =>
  handStroke(hand, { left: 0, top: 0, size: 100 }, { seed, brush: { size: 20, angle: 3 }, ink: { density: 1, load: 1, dryness: 0, bleed: 0 }, hasPressure: true }),
)

/** 最初の 1 画を終えるまでの形と、かかった時間 */
function playFirst(speed: number, tick: number) {
  const player = new TehonPlayer(strokes)
  player.play('step', speed)
  const dabs: Dab[] = []
  let time = 0
  while (player.isPlaying) {
    dabs.push(...player.advance(tick).dabs)
    time += tick
  }
  return { player, dabs, time }
}

describe('TehonPlayer', () => {
  it('書いたときと同じ形を、同じ時間をかけて描く', () => {
    const { dabs, time } = playFirst(1, 16)
    const all = dabsOf(strokes[0]!)
    // 最後の区間は、書き終えたときに線全体を描き直して仕上げる
    expect(dabs).toEqual(all.slice(0, dabs.length))
    expect(dabs.length).toBeGreaterThan(all.length * 0.8)
    expect(Math.abs(time - strokes[0]!.samples.at(-1)!.t)).toBeLessThanOrEqual(16)
  })

  it('速さを変えても形は変わらず、時間だけが変わる', () => {
    const [slow, fast] = [playFirst(0.5, 16), playFirst(2, 16)]
    expect(slow.dabs).toEqual(fast.dabs)
    expect(slow.time / fast.time).toBeGreaterThan(3.5)
  })

  it('1 画ずつなら止まり、続きから全部を進められる', () => {
    const { player } = playFirst(1, 16)
    expect([player.done, player.isPlaying, player.isDone]).toEqual([1, false, false])
    player.play('all', 1)
    for (let i = 0; i < 1000 && player.isPlaying; i++) player.advance(16)
    expect([player.done, player.isDone]).toEqual([2, true])
  })
})
