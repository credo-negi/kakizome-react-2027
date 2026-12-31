---
name: phase0-setup
description: Phase 0 の開発環境を構築する。Vite + React + TypeScript の雛形、often-material-react の組み込み、HTTPS での LAN 公開、HTTP での代替機能の土台、検査コマンドを用意する。「フェーズ0」「環境構築」「セットアップ」「LAN で開けない」と言われたら使う。
---

# Phase 0: 開発環境

受け入れ条件は `docs/PLAN.md` の Phase 0。先に「2. 技術選定」も読む。

## 1. 雛形

このディレクトリには既に CLAUDE.md と docs がある。`npm create vite` を直接ここで実行しない。

1. スクラッチ用ディレクトリで `npm create vite@latest app -- --template react-ts --no-interactive` を実行する。
2. 必要なファイルだけを移す。`.gitignore` は既存の内容に統合し、上書きしない。
3. `package.json` の `name` を `kakizome-react-2027` にする。
4. `index.html` は `lang="ja"`、`viewport-fit=cover` を付ける。
5. テンプレートの見本画面と画像は消す。

## 2. UI ライブラリ

```sh
mkdir -p vendor
npm pack ../often-material-react --pack-destination vendor
npm install ./vendor/often-material-react-0.0.1.tgz sass-embedded
npm ls react   # 1 つに揃っていること
```

- tarball に入るのは隣の `dist/`。古そうでも隣のリポジトリで勝手にビルドせず、ユーザーに確認する。
- 配布物には Google の `material-color-utilities`(Apache-2.0)が組み込まれている。
  `THIRD_PARTY_NOTICES.md` を作り、その名称と LICENSE 全文を載せる。
- `often-material-react/style.css` を `src/main.tsx` で一度だけ読む。
- 更新時に版数が同じままだと lockfile の整合性検査に引っかかる。入れ直して lockfile も更新する。

## 3. LAN 公開

`@vitejs/plugin-basic-ssl` を、`lan` モードのときだけ有効にする。

```ts
export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'lan' && basicSsl()],
  server: { host: mode === 'lan' },
}))
```

`mode === 'lan-http'` では、証明書なしで `host` だけ有効にする。上の例に加えること。

`dev:lan` は `vite --mode lan`、`dev:lan-http` は `vite --mode lan-http`。URL の QR コードも表示する。使うパッケージは導入前に Vite の対応版を確認する。

- `--host` は VPN を含む全インターフェースに公開する。README に、信頼できる LAN でだけ使うことを書く。
- `.local` のホスト名で開く場合は `server.allowedHosts` の追加が要る。IP アドレスなら不要。

つながらないときは、次の順に確認する: 同じ Wi-Fi か → ゲスト用 Wi-Fi の端末間遮断 → macOS のファイアウォール → VPN。

証明書の警告を越えられない端末では `vite-plugin-mkcert` に切り替える。
Mac の信頼設定を変更するため、導入前にユーザーの了承を得る。

## 4. 検査

- `check`: `tsc -b && oxlint && vitest run`
- `test:e2e`: Playwright。Chromium と WebKit。HTTP の状態も `http://<LAN の IP>` で走らせる
  (`localhost` は HTTP でも制限を受けないので、代わりにならない)
- `src/engine/` から React や他の層を import したら失敗する検査を入れる。
  oxlint の `no-restricted-imports` を使い、わざと違反させて効くことを確かめる。

## 5. src/platform/

PLAN の「HTTP での代替機能」の表に沿って、API の有無の判定と代替を置く。
他の層で `navigator.share` などを直接呼ぶと失敗する検査も入れる。

- 判定は API の有無で行う。`isSecureContext` や URL で分岐しない。
- 起動時に 1 回だけ判定し、テストで差し替えられるようにする。
- この段階で中身を作るのは ID の生成と筆跡の取得だけ。共有などは Phase 6 で足す。

## 6. 公開の準備

- リポジトリのライセンスをユーザーに確認し、`LICENSE` を置く。
- 最初のコミットの前に `git status` を見て、PLAN の「公開のための規則」に反するものが無いか確かめる。

## 7. 診断画面

`?debug` で次を表示する。実機では開発者ツールを開きにくいため、以後のフェーズでも使う。

- `isSecureContext`、`getCoalescedEvents`、`navigator.canShare`、WebGL2、`MAX_TEXTURE_SIZE`
- 触れている間の `pointerType`、`pressure`、`altitudeAngle`、`azimuthAngle`、`tiltX/Y`、
  coalesced の点数、1 秒あたりの点数

## 終了

`verify-app` で確認し、PLAN.md を更新する。実機の項目はユーザーに依頼し、診断画面の値を教えてもらう。
