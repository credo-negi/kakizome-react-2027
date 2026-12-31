---
name: verify-app
description: 書き初めアプリを起動して動作を確かめる。スクリーンショット、筆跡の自動入力、実機確認の依頼手順。描画・入力・UI を変えた後、または「動作確認」「実機で試したい」「スクリーンショット」と言われたら使う。
---

# 動作確認

## 1. 自動検査

`npm run check` と `npm run build`。失敗したら先に直す。

## 2. ブラウザで見る

開発サーバーを起動し、Playwright で操作して画像を撮り、**その画像を自分で開いて見る**。
終わったら自分が起動したサーバーだけを止める。

| 画面 | 大きさ |
| --- | --- |
| スマホ | 360 × 740、タッチ有効 |
| タブレット | 820 × 1180 |
| PC | 1280 × 800 |

### 筆跡の入力

Playwright の `mouse` では筆圧と傾きを渡せない。ページ内で `PointerEvent` を作って送る。

```ts
target.dispatchEvent(new PointerEvent('pointermove', {
  bubbles: true, cancelable: true, isPrimary: true,
  pointerId: 1, pointerType: 'pen', buttons: 1,
  clientX, clientY, pressure, altitudeAngle, azimuthAngle,
}))
```

- 作ったイベントでは `setPointerCapture` が例外になりうる。失敗しても描ける実装にしておく。
- `getCoalescedEvents()` は空になる。1 フレームに複数の点を送って代わりにする。
- HTTP の状態は `http://<LAN の IP>`(`dev:lan-http`)で確かめる。`localhost` では再現しない。
- 点の間に実際の時間を空ける。速さから筆圧を補うため、一度に送ると別の線になる。

### 見る点

- 筆圧あり(`pen`)と、なし(`touch`)の両方
- 線に途切れ、角張り、円の連なり、継ぎ目の濃淡が無いか
- コンソールにエラーが無いか

ヘッドレスのブラウザはソフトウェア描画になることがある。速度の判断には使わない。

## 3. 実機

指の感触、ペン、共有、速度は実機でしか分からない。ユーザーに依頼する。

1. `npm run dev:lan` を起動し、URL を伝える。
2. 証明書の警告が出ることと、進み方を伝える。
3. 試してほしいことを 3 つ以内に絞り、見る点を具体的に書く。
   例:「速く払ったとき、先が細くなって終わるか」
4. 不具合があれば `?debug` の表示を教えてもらう。

## 4. 報告

確かめたこと、実機待ちのこと、失敗したことを分けて書く。確かめていない項目に PLAN.md のチェックを付けない。
