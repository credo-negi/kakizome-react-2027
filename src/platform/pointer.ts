type CoalescingEvent<T> = { getCoalescedEvents?: () => T[] }

/**
 * 前回の pointermove から今回までの全点を、古い順に返す。
 *
 * coalesced events が無い環境(HTTP、iOS 18.2 未満)や空のときは、イベント自身を 1 点として返す。
 * iOS 18.2 では coalesced 側の pointerId が誤っている報告があるため、
 * ポインターの識別には必ず親イベントの pointerId を使うこと。
 */
export function getPointerSamples<T extends object>(event: T & CoalescingEvent<T>): T[] {
  const samples = event.getCoalescedEvents?.() ?? []
  return samples.length > 0 ? samples : [event]
}

type PredictingEvent<T> = { getPredictedEvents?: () => T[] }

/** この先の動きの予測。無い環境では空を返す。仮の表示だけに使い、作品には残さない */
export function getPredictedPoints<T extends object>(event: T & PredictingEvent<T>): T[] {
  return event.getPredictedEvents?.() ?? []
}
