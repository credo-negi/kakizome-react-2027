# UI 部品の採否

`often-material-react` の部品を使うか、`src/ui/` に自作するかの記録。
判定の基準は [PLAN.md](PLAN.md) の「自作に切り替える基準」。2027-01-01 に `?gallery` で、ライトとダーク・360px と 720px を点検した(Chromium と WebKit。実機は未確認)。

使うときの決まり:

- `filledTonal` には `color="secondary"` を付ける。既定では濃いえんじになり、主ボタンと競合する。
- ダークでは `error` の塗りが主ボタンとほぼ同じ色になる。消す操作は必ず文言とアイコンでも示す。

| 部品 | 用途 | 採否 | 理由・確認日 |
| --- | --- | --- | --- |
| ThemeProvider | 配色 | 自作 | `seedColor` は最初の描画の後に反映され、既定の緑(`#006b5a`)が一瞬見える。`npm run theme:generate` で作る `colors.css` と `applyColorScheme` に替えた |
| Slider | 太さ・濃さなど | 自作 | ライブラリに無い |
| Floating toolbar | 主な操作 | 自作 | ライブラリに無い |
| ToolbarButton | ツールバーの中 | 自作 | 名前付きで 48×48px のものがライブラリに無い |
| ChoiceGroup | 1 つを選ぶ | 自作 | ライブラリの `ButtonGroup`(connected)はボタンがつながらず離れて並び、選択中と非選択の色も近い |
| AngleDial | 筆先の向き | 自作 | ライブラリに無い |
| CardChoice | 見本を見比べて 1 つを選ぶ | 自作 | ライブラリに無い |
| Button / IconButton | 全般 | ライブラリ | 高さ 40px(s)なので、よく使うものは `size="m"` にする |
| FAB | 保存・共有の入口 | ライブラリ | ツールバーの隣に置く |
| Switch | 入 / 切 | ライブラリ | |
| BottomSheet / SideSheet | 設定 | ライブラリ | 閉じた直後に紙へ触れられ、フォーカスも戻る。中の Slider と指の操作が干渉しない |
| TextField | お手本の文字 | ライブラリ | 複数行・文字数・補足が揃い、ダークでも読める(2027-01-01) |
| Dialog | 確認 | ライブラリ | |
| FullScreenDialog | 保存・共有 | 自作 | ライブラリの `Dialog` は小さな確認用で、画像を大きく見せられない |
| Snackbar | 新しい版の知らせ | 自作 | ライブラリのものは画面の中央に幅 600px で固定され、横向きのスマホで共有ボタンに重なる。閉じるボタンも含め 48px で押せるようにした |
