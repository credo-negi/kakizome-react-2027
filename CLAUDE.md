# 書き初め (kakizome-react-2027)

スマホからペンタブレットまで、本格的な書き初めを
楽しめる Web アプリ。Vite + React + TypeScript。

## 参照ルール

詳細は docs/ にある。必要な時だけ読むこと。

- 全体計画・進捗・受け入れ条件: docs/PLAN.md
- UI 部品の採否: docs/ui-components.md
- 筆と墨のモデル: docs/brush-engine.md
  - src/engine/ を触る前に必ず読む
- フェーズ作業は対応する skill を使う
  - phase0-setup 〜 phase7-release
  - ext-features: 本体完成後の拡張
- 横断的な skill
  - verify-app: 動作確認と実機確認
  - m3e-ui: UI の実装・修正
  - brush-tuning: 書き味の調整

## コマンド

```sh
npm run dev        # localhost のみ
npm run dev:lan    # HTTPS で LAN に公開
npm run dev:lan-http  # HTTP の代替機能を確認
npm run check      # 型 + lint + 単体テスト
npm run build      # 本番ビルド
npm run test:e2e   # Playwright
npm run theme:generate  # 配色を作り直す
npm run icons:generate  # アイコンを作り直す
```

## 構成と依存の向き

```
src/engine/   筆・墨・描画。React と DOM に非依存
src/input/    PointerEvent → Sample の変換
src/platform/ API の有無の判定と代替機能
src/paper/    紙の寸法・下敷き・表示変換
src/storage/  保存・書き出し・共有
src/state/    設定ストア (zustand)
src/ui/       UI 部品の窓口。自作と再公開
src/features/ 画面。上記を組み合わせる
pwa/          圏外で使うための Service Worker
```

- engine は他の層を import しない
  - WebGL は engine/render/ だけが触る

## 守ること

- 筆跡の座標・筆の太さは mm。px を混ぜない
- 描画中に React の state を更新しない
  - 入力と描画は ref と rAF で回す
- 作品の正本はストローク列。画像は派生物
  - 同じ入力から必ず同じ絵を再生成できること
  - engine 内で Math.random と現在時刻を使わない
- 筆圧・傾きは無い前提でも書けるようにする
  - 端末名で分岐せず、実際の値で判定する
- 紙は常に白系、墨は黒系。テーマ色を混ぜない
- UI の色は --omr-color-* だけを使う
- 画面は UI 部品を src/ui からだけ import する
- HTTPS 専用 API は src/platform/ だけで使い、
  代替機能を必ず用意する (PLAN の表)
- 文言は日本語。書道用語は PLAN の用語集に従う

## 公開リポジトリの規則

public。詳細は PLAN の「公開のための規則」。

- 他者の創作物を入れない (書・フォント・画像・音)
  - 質感・お手本・基準ストロークは自作する
- IP アドレス・絶対パス・鍵・個人の作品を入れない

## 落とし穴 (検証済み)

- ライブラリの ThemeProvider は使わない
  - 色が遅れて付き、既定の緑が一瞬見える
  - 配色は src/ui/theme/colors.css (自動生成)
- 設定を足すときは state/settingsSchema.ts に
  既定値と検査の両方を書く
- アイコンを足すときは src/ui/Icon/icons.ts へ
- 開発用の画面: ?tune (書き味), ?gallery, ?debug
- LAN の HTTP では筆の入力 API が欠ける
  - 書き味の確認は dev:lan (HTTPS) で行う
- ../often-material-react は別リポジトリ
  - 参照のみ。変更はユーザーの了承を得てから

## 作業の終え方

- npm run check と build を通す
- 描画や UI を変えたら verify-app で目視する
- PLAN.md のチェックボックスを更新する
  - 実機でしか確かめられない項目は、確認するまで
    チェックせず、ユーザーに依頼する
- このファイルは 100 行以内を保つ
