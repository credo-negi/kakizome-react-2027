import { useEffect, useEffectEvent, useState, type RefObject } from 'react'
import type { ImageOptions } from '../../engine/render/Renderer'
import { copyImage, requestPersistence, shareImage } from '../../platform'
import { useSettings } from '../../state/settings'
import { imageFileName } from '../../storage/image'
import { Button, ChoiceGroup, FullScreenDialog, Icon } from '../../ui'
import { SwitchRow } from '../shell/SwitchRow'
import type { PaperStage } from '../stage/PaperStage'
import styles from './ShareScreen.module.scss'

const BACKGROUNDS: { value: ImageOptions['background']; label: string }[] = [
  { value: 'paper', label: '和紙' },
  { value: 'white', label: '白' },
  { value: 'none', label: '透明' },
]

const COPY_MESSAGES = {
  copied: 'コピーしました。',
  tried: 'コピーを試しました。貼り付けできないときは、画像を長押し(マウスなら右クリック)してコピーしてください。',
  unavailable: 'コピーできませんでした。画像を長押し(マウスなら右クリック)してコピーしてください。',
} as const

type Made = { options: ImageOptions; file: File; url: string }

type ShareScreenProps = { stageRef: RefObject<PaperStage | null>; onClose: () => void }

/**
 * 画像での保存と共有。
 *
 * 共有画面はタップの直後にしか開けないため、画像は開いた時点で作っておく。
 */
export function ShareScreen({ stageRef, onClose }: ShareScreenProps) {
  const [options, setOptions] = useState<ImageOptions>({ background: 'paper', hasGuides: false })
  const [made, setMade] = useState<Made | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [hasFailed, setHasFailed] = useState(false)
  const [message, setMessage] = useState('')
  /** OS の共有画面を使えず、画像そのものから保存・共有してもらう */
  const [isByHand, setIsByHand] = useState(false)
  const hasUnderlay = useSettings((state) => state.underlay.kind !== 'none')
  const isReady = made?.options === options

  const finish = useEffectEvent((next: Made) => setMade(next))
  useEffect(() => void requestPersistence(), [])
  useEffect(() => {
    const abort = new AbortController()
    // 紙を表示できない端末では stage が無い
    const image = stageRef.current?.renderImage(options, abort.signal) ?? Promise.reject(new Error('紙がありません'))
    image.then(
      (blob) => {
        if (abort.signal.aborted) return
        const file = new File([blob], imageFileName(new Date()), { type: 'image/png' })
        finish({ options, file, url: URL.createObjectURL(file) })
      },
      () => {
        if (!abort.signal.aborted) setHasFailed(true)
      },
    )
    return () => abort.abort()
  }, [options, attempt, stageRef])
  // 次の画像に替わるまでは、前の画像を表示しておく
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.url) }, [made])

  function change(changes: Partial<ImageOptions>) {
    setOptions({ ...options, ...changes })
    setMessage('')
    setHasFailed(false)
  }

  async function share() {
    setMessage('')
    if ((await shareImage(made!.file)) === 'unavailable') setIsByHand(true)
  }

  async function copy() {
    setMessage(COPY_MESSAGES[await copyImage(made!.file)])
  }

  function download() {
    const link = document.createElement('a')
    link.href = made!.url
    link.download = made!.file.name
    link.click()
  }

  const secondary = (
    <>
      <Button size="m" variant={isByHand ? 'filled' : 'filledTonal'} color={isByHand ? 'primary' : 'secondary'} disabled={!isReady} icon={<Icon name="download" />} onClick={download}>
        ダウンロード
      </Button>
      <Button size="m" variant="outlined" disabled={!isReady} icon={<Icon name="content_copy" />} onClick={copy}>
        コピー
      </Button>
    </>
  )

  return (
    <FullScreenDialog title={isByHand ? '画像から共有' : '画像で保存・共有'} onClose={onClose}>
      <div className={styles.root} data-by-hand={isByHand || undefined}>
        <div className={styles.preview} aria-busy={!isReady && !hasFailed}>
          {made && <img src={made.url} alt="書いた作品" data-transparent={made.options.background === 'none' || undefined} />}
        </div>
        <div className={styles.controls}>
          {isByHand ? (
            <p>この画面からは、ほかのアプリへ直接渡せません。画像を長押し(マウスなら右クリック)して、保存や共有を選んでください。</p>
          ) : (
            <>
              <ChoiceGroup
                label="背景"
                options={BACKGROUNDS}
                value={options.background}
                onChange={(background) => change({ background })}
              />
              <SwitchRow
                label="下敷きの線を入れる"
                detail={hasUnderlay ? '練習の記録を残すときに' : '「紙」で下敷きを選ぶと使えます'}
                checked={options.hasGuides}
                disabled={!hasUnderlay}
                onChange={(hasGuides) => change({ hasGuides })}
              />
            </>
          )}
          <div className={styles.actions}>
            {!isByHand && (
              <Button size="m" disabled={!isReady} icon={<Icon name="share" />} onClick={share}>
                共有
              </Button>
            )}
            {secondary}
            {isByHand && <Button size="m" variant="text" onClick={() => setIsByHand(false)}>戻る</Button>}
          </div>
          <p role="status" className={styles.note}>
            {!isReady && !hasFailed ? '画像を作っています…' : message}
          </p>
          {hasFailed && (
            <div role="alert">
              <p>画像を作れませんでした。ほかのアプリやタブを閉じてから、もう一度試してください。</p>
              <Button
                variant="outlined"
                onClick={() => {
                  setHasFailed(false)
                  setAttempt(attempt + 1)
                }}
              >
                もう一度
              </Button>
            </div>
          )}
          {!isByHand && (
            <p className={styles.note}>
              スマホの写真アプリに入れるには、「共有」を押して「画像を保存」を選びます。「ダウンロード」では、ファイルの一覧に入ることがあります。
            </p>
          )}
        </div>
      </div>
    </FullScreenDialog>
  )
}
