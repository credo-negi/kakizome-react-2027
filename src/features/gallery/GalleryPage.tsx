import { useState, type ReactNode } from 'react'
import { useSettings } from '../../state/settings'
import {
  BottomSheet, Button, ChoiceGroup, Dialog, FloatingToolbar, Icon, IconButton, SideSheet, Slider, Snackbar, Switch,
  ToolbarButton,
} from '../../ui'
import styles from './GalleryPage.module.scss'

const KINDS = ['大筆', '中筆', '小筆'] as const

/** 使う部品を並べて点検するための画面(?gallery) */
export default function GalleryPage() {
  const update = useSettings((state) => state.update)
  const [size, setSize] = useState(12)
  const [kind, setKind] = useState<(typeof KINDS)[number]>('大筆')
  const [isOn, setIsOn] = useState(true)
  const [open, setOpen] = useState<'bottom' | 'side' | 'dialog' | 'snackbar' | null>(null)
  const openChange = (id: NonNullable<typeof open>) => ({
    open: open === id,
    onOpenChange: (next: boolean) => setOpen(next ? id : null),
  })
  const slider = <Slider label="筆の太さ" value={size} onChange={setSize} min={2} max={40} format={(v) => `${v} mm`} />

  return (
    <main className={styles.page}>
      <h1>部品の一覧</h1>
      <Section title="配色">
        <Button variant="text" onClick={() => update({ colorScheme: 'light' })}>明るい</Button>
        <Button variant="text" onClick={() => update({ colorScheme: 'dark' })}>暗い</Button>
      </Section>
      <Section title="Button">
        <Button>保存する</Button>
        <Button variant="filledTonal" color="secondary">選ぶ</Button>
        <Button variant="outlined">やめる</Button>
        <Button variant="text">詳しく</Button>
        <Button color="error" icon={<Icon name="delete" size={20} />}>作品を消す</Button>
        <Button disabled>保存する</Button>
      </Section>
      <Section title="IconButton">
        {(['filled', 'filledTonal', 'outlined', 'standard'] as const).map((variant) => (
          <IconButton key={variant} variant={variant} color={variant === 'filledTonal' ? 'secondary' : 'primary'} size="m" aria-label={`閉じる(${variant})`}><Icon name="close" /></IconButton>
        ))}
        <IconButton size="m" selected aria-label="筆"><Icon name="brush" filled /></IconButton>
      </Section>
      <Section title="ChoiceGroup">
        <div className={styles.fill}>
          <ChoiceGroup
            label="筆の種類"
            options={KINDS.map((each) => ({ value: each, label: each }))}
            value={kind}
            onChange={setKind}
          />
        </div>
      </Section>
      <Section title="Switch">
        <Switch aria-label="にじみ" checked={isOn} onChange={(event) => setIsOn(event.target.checked)} />
        <Switch aria-label="かすれ" checked={!isOn} onChange={(event) => setIsOn(!event.target.checked)} />
        <Switch aria-label="使えない設定" disabled />
      </Section>
      <Section title="Slider">
        <div className={styles.fill}>
          {slider}
          <Slider label="いちばん細い" value={0} onChange={() => {}} min={0} max={10} />
          <Slider label="いちばん太い" value={10} onChange={() => {}} min={0} max={10} />
          <Slider label="使えない設定" value={4} onChange={() => {}} min={0} max={10} disabled />
        </div>
      </Section>
      <Section title="FloatingToolbar">
        {(['horizontal', 'vertical'] as const).map((orientation) => (
          <FloatingToolbar key={orientation} aria-label={`道具(${orientation})`} orientation={orientation}>
            <ToolbarButton icon="brush" label="筆" active />
            <ToolbarButton icon="water_drop" label="墨" />
            <ToolbarButton icon="undo" label="戻す" disabled />
            <ToolbarButton icon="more_horiz" label="その他" />
          </FloatingToolbar>
        ))}
      </Section>
      <Section title="重ねて出すもの">
        <Button variant="outlined" onClick={() => setOpen('bottom')}>BottomSheet</Button>
        <Button variant="outlined" onClick={() => setOpen('side')}>SideSheet</Button>
        <Button variant="outlined" onClick={() => setOpen('dialog')}>Dialog</Button>
        <Button variant="outlined" onClick={() => setOpen('snackbar')}>Snackbar</Button>
      </Section>

      <BottomSheet {...openChange('bottom')} showCloseButton>
        <BottomSheet.Title>筆</BottomSheet.Title>
        <BottomSheet.Main>{slider}</BottomSheet.Main>
      </BottomSheet>
      <SideSheet {...openChange('side')} variant="modal" width={320}>
        <SideSheet.Header>筆</SideSheet.Header>
        <SideSheet.Main>{slider}</SideSheet.Main>
      </SideSheet>
      <Dialog {...openChange('dialog')} alert>
        <Dialog.Headline>作品を消しますか?</Dialog.Headline>
        <Dialog.SupportingText>書いた字は元に戻せません。</Dialog.SupportingText>
        <Dialog.Actions>
          <Button variant="text" onClick={() => setOpen(null)}>やめる</Button>
          <Button variant="text" color="error" onClick={() => setOpen(null)}>消す</Button>
        </Dialog.Actions>
      </Dialog>
      <Snackbar {...openChange('snackbar')} actionLabel="戻す" onAction={() => setOpen(null)}>作品を消しました</Snackbar>
    </main>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      <div className={styles.row}>{children}</div>
    </section>
  )
}
