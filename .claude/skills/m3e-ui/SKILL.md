---
name: m3e-ui
description: Material 3 Expressive の UI を実装・修正する。often-material-react の使い方、自作部品の作り方、配色・形・動きの規則。ボタン、シート、スライダー、ツールバー、テーマ、見た目を触るときに使う。
---

# M3 Expressive の UI

## 部品の選び方

画面からは `src/ui` だけを import する。採否は `docs/ui-components.md` にある。

1. `often-material-react` にあり、点検に通っていればそれを使う。
   一覧は `node_modules/often-material-react/dist/src/index.d.ts`。
   使う前に `../often-material-react/docs/components/<name>.md` を読む(ある場合)。
2. 無い、または点検に落ちたら `src/ui/` に作る。ユーザーの了承済みなので、確認は要らない。
   無理な CSS の上書きで直そうとしない。名前と主な props は揃え、画面側を直さずに差し替える。
3. ライブラリの問題は記録してユーザーに伝える。`../often-material-react` を直接直さない。

### 点検

未完成のライブラリなので、使う前に `?gallery` に並べて見る。1 つでも当たれば自作に替える。

- 色がえんじのテーマに従わない。文字と背景の比が 4.5:1(大きな文字と部品の境界は 3:1)に届かない
- 並べたときに高さ・角・余白・動きが揃わない
- タッチ、キーボード、読み上げのどれかで正しく動かない
- シートの開閉直後に紙へ書けない、スクロールが残るなど、描画の邪魔をする

一部だけ自作にして不揃いになるなら、同じ仲間(Button と IconButton など)をまとめて替える。
結果は `docs/ui-components.md` に、理由と日付を付けて書く。

ライブラリの部品は `className` と `style` を受け取らない。配置は外側の要素で行う。

## 配色

- 種の色は `#9F353A`、`variant` は `content`。`scripts/theme/main.jsx` にあり、変えたら
  `npm run theme:generate` を実行する。`colors.css` を手で直さない。
- 使えるのは `--omr-color-*` だけ。16 進数を直接書かない。例外は `src/engine/` の紙と墨の色。
- `primary-container` は濃いえんじ。上に載せる文字は必ず `on-primary-container` を使う。
- `filledTonal` には `color="secondary"` を付ける。
- えんじは主な操作に絞る。広い面は `surface` 系にして、紙を引き立てる。
- 落款の朱はテーマと無関係の固定色で、`src/engine/` に置く。
- 削除などの警告は `error`。えんじと近いので、色だけに頼らず文言とアイコンでも示す。

## 自作部品

ライブラリの流儀に合わせる: 1 部品 1 ディレクトリ、CSS Modules(Sass)、`ref` は props で受け取る、
`:hover` は `(hover: hover) and (pointer: fine)` の中だけ、フォーカスの輪は `:focus-visible`。

寸法と動きは推測で決めない。公式の値を androidx の `*Tokens.kt`
(`SliderTokens`、`FloatingToolbarTokens`)で確かめ、出典をコメントに残す。

- **Slider**: 土台は `<input type="range">`。キーボードと読み上げが最初から効く。
  値の表示と `aria-valuetext`(単位付き)を付ける。シートの中では、縦スクロールと取り合わないよう
  `touch-action: pan-y` にする。
- **Floating toolbar**: `role="toolbar"` と `aria-label`。矢印キーで移動する。
- 触れる範囲は 48 × 48px 以上。

## Expressive らしさ

- 押す・選ぶで角の形が変わる。主なボタンは大きく、形で目立たせる。
- 動きはばねを基本にし、位置や大きさに使う。色と透明度は行き過ぎさせない。
- `prefers-reduced-motion` では動きを消す。
- 書いている間は何も動かさない。

## 文言

短い日本語。「墨を濃く」のように、書道の言葉と日常の言葉を選ぶ。
「パラメータ」「レンダリング」などの開発用語を画面に出さない。

## 確認

ライトとダーク、幅 360px、文字サイズ 200%、キーボードだけの操作。`verify-app` で画像を見る。
