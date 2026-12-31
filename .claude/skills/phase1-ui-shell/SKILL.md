---
name: phase1-ui-shell
description: Phase 1 のテーマと画面の骨組みを作る。えんじ色の Material 3 Expressive テーマ、Slider と Floating toolbar の自作、スマホとタブレットのレイアウト。「フェーズ1」「テーマ」「画面の骨組み」と言われたら使う。
---

# Phase 1: テーマと画面の骨組み

受け入れ条件は `docs/PLAN.md` の Phase 1。「3. 画面」と「配色」も読む。
部品の作り方と配色の規則は `m3e-ui` skill を読み込んで従う。

## 手順

1. **テーマ**: 配色は `seedColor="#9F353A" variant="content"`。
   ただし実行時に渡すと、既定の緑が一瞬見える(`docs/ui-components.md`)。
   ライトとダークの `--omr-color-*` を生成して CSS に書き出し、ライブラリの CSS より後に読む。
   `ThemeProvider` には `colorScheme` だけを渡す。手で色を書き写さず、生成スクリプトを残す。
   最初の描画から正しい色であることを e2e で確かめる。
   `colorScheme` は `light | dark` しか取らないので、「端末に合わせる」は `matchMedia` で解決して渡す。
   `<meta name="theme-color">` も合わせる。
2. **確認**: 描画後の `--omr-color-primary` が light で `#7f1d25` になること。青なら variant が渡っておらず、緑なら上書きの CSS が効いていない。
3. **アイコン**: Material Symbols Outlined を読み込む。BottomSheet など**ライブラリ内部でも使う**ため、
   文字を絞り込むなら内部で使う名前も含める(隣のリポジトリで `MaterialSymbol` を検索)。
4. **部品の点検**: `?gallery` に使う予定の部品をすべて並べ、ライトとダークで見る。
   `docs/ui-components.md` に採否を書き、`src/ui/index.ts` から公開する。基準は `m3e-ui` skill。
5. **`src/ui/Slider`**、**`src/ui/FloatingToolbar`** を作る。
6. **レイアウト**: 高さは `100dvh`、余白に `env(safe-area-inset-*)`。
7. **設定ストア**: zustand。値と既定値だけを置き、描画中の状態は入れない。

## 触って描く画面のための土台

- 紙の領域だけに `touch-action: none`。シートの中はスクロールできるよう残す。
- `overscroll-behavior: none`(引っ張り更新の防止)
- 紙の領域に `user-select: none` と `-webkit-touch-callout: none`
- iOS では `touch-action` だけで防げない操作がある。実機で起きたら `passive: false` の
  `touchmove` で `preventDefault()` する。React の `onTouchMove` では passive の指定ができない。
- 画面端のスワイプで戻る操作は防げない。左右の端に描画領域を密着させない。

## 終了

`verify-app` で 360×740 と 1280×800 を、ライトとダークの両方で撮り、目視してから PLAN.md を更新する。
