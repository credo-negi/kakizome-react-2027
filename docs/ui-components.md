# UI 部品の採否

`often-material-react` の部品を使うか、`src/ui/` に自作するかの記録。
判定の基準は [PLAN.md](PLAN.md) の「自作に切り替える基準」。Phase 1 で点検して埋める。

| 部品 | 用途 | 採否 | 理由・確認日 |
| --- | --- | --- | --- |
| ThemeProvider | 配色 | **要対応** | `variant="content"` で最終的な配色は正しい。ただし `seedColor` は最初の描画の後に反映されるため、既定の緑(`#006b5a`)が一瞬見えることがある(2027-01-01 スクリーンショットで確認) |
| Slider | 太さ・濃さなど | 自作 | ライブラリに無い |
| Floating toolbar | 主な操作 | 自作 | ライブラリに無い |
| Button / IconButton | 全般 | 未点検 | Button は Phase 0 の仮画面で使用中 |
| ButtonGroup | 種類の選択 | 未点検 | |
| Switch | 入 / 切 | 未点検 | |
| BottomSheet / SideSheet | 設定 | 未点検 | |
| Dialog | 確認 | 未点検 | |
| Snackbar | 結果の通知 | 未点検 | |
