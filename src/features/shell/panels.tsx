import { useState, type RefObject } from 'react'
import { isInstalled } from '../../platform'
import { useApp } from '../../state/app'
import { useAutosave } from '../../state/autosave'
import { useSettings, type ColorSchemeSetting } from '../../state/settings'
import { Button, ChoiceGroup, Dialog, Icon } from '../../ui'
import type { PaperStage } from '../stage/PaperStage'
import { SealPanel } from '../seal/SealPanel'
import { TehonPanel } from '../tehon/TehonPanel'
import { BrushPanel } from './BrushPanel'
import { InkPanel } from './InkPanel'
import type { PanelId } from './panelInfo'
import { PaperPanel } from './PaperPanel'
import styles from './panels.module.scss'

type PanelContentProps = {
  panel: PanelId
  stageRef: RefObject<PaperStage | null>
  onPanelChange: (panel: PanelId) => void
  onClose: () => void
}

export function PanelContent({ panel, stageRef, onPanelChange, onClose }: PanelContentProps) {
  if (panel === 'paper') return <PaperPanel stageRef={stageRef} />
  if (panel === 'brush') return <BrushPanel stageRef={stageRef} />
  if (panel === 'ink') return <InkPanel stageRef={stageRef} />
  if (panel === 'tehon') return <TehonPanel stageRef={stageRef} />
  if (panel === 'seal') return <SealPanel stageRef={stageRef} onClose={onClose} />
  return <MorePanel onPanelChange={onPanelChange} />
}

const SCHEMES: { value: ColorSchemeSetting; label: string }[] = [
  { value: 'system', label: '自動' },
  { value: 'light', label: '明るい' },
  { value: 'dark', label: '暗い' },
]

function MorePanel({ onPanelChange }: Pick<PanelContentProps, 'onPanelChange'>) {
  const isAutosaving = useAutosave((state) => state.isWorking)
  const colorScheme = useSettings((state) => state.colorScheme)
  const { update, reset } = useSettings.getState()
  const { isOfflineReady, install } = useApp()
  const [isAsking, setIsAsking] = useState(false)
  return (
    <div className={styles.stack}>
      <div>
        <Button variant="filledTonal" color="secondary" size="m" icon={<Icon name="menu_book" />} onClick={() => onPanelChange('tehon')}>
          お手本をなぞる
        </Button>
      </div>
      <div>
        <Button variant="filledTonal" color="secondary" size="m" icon={<Icon name="approval" />} onClick={() => onPanelChange('seal')}>
          落款を押す
        </Button>
      </div>
      <section>
        <h3>書きかけの字</h3>
        <p className={styles.note}>
          {isAutosaving
            ? 'この端末に自動で残ります。長く使わないと消えることがあるので、できあがったら「共有」から画像で保存してください。'
            : '今は残せません。閉じる前に、「共有」から画像で保存してください。'}
        </p>
      </section>
      {isOfflineReady && (
        <section>
          <h3>圏外で使う</h3>
          <p className={styles.note}>
            つながっていなくても、このまま書けます。文字のお手本と落款の毛筆の書体は、つながっているときに一度使った字だけが出ます。
          </p>
          {!isInstalled() && (
            <>
              <p className={styles.note}>
                ホーム画面に置くと、アプリのように開けます。
                {!install && 'ブラウザの「共有」やメニューから「ホーム画面に追加」を選んでください。'}
                今の書きかけは引き継がれないことがあるので、先に画像で保存してください。
              </p>
              {install && <Button variant="outlined" onClick={install}>ホーム画面に置く</Button>}
            </>
          )}
        </section>
      )}
      <ChoiceGroup
        label="画面の明るさ"
        options={SCHEMES}
        value={colorScheme}
        onChange={(value) => update({ colorScheme: value })}
      />
      <section>
        <h3>困ったとき</h3>
        <Button variant="outlined" href="?debug">
          この端末でできることを調べる
        </Button>
      </section>
      <section>
        <h3>設定</h3>
        <Button variant="outlined" onClick={() => setIsAsking(true)}>設定をはじめに戻す</Button>
      </section>
      {/* 本番ビルドのときに作られるファイル(vite.config.ts) */}
      {import.meta.env.PROD && (
        <section>
          <h3>このアプリについて</h3>
          <Button variant="outlined" href="licenses.txt">使っているソフトウェアのライセンス</Button>
        </section>
      )}
      <Dialog open={isAsking} onOpenChange={setIsAsking} alert>
        <Dialog.Headline>設定をはじめに戻しますか?</Dialog.Headline>
        <Dialog.SupportingText>筆・墨・下敷きなどの設定が、最初の状態に戻ります。書いた字は消えません。</Dialog.SupportingText>
        <Dialog.Actions>
          <Button variant="text" onClick={() => setIsAsking(false)}>やめる</Button>
          <Button
            variant="text"
            onClick={() => {
              reset()
              setIsAsking(false)
            }}
          >
            戻す
          </Button>
        </Dialog.Actions>
      </Dialog>
    </div>
  )
}
