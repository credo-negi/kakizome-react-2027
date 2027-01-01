# 書き初め

スマホからペンタブレットまで、本格的な書き初めを楽しめる Web アプリです。

**[書いてみる](https://credo-negi.github.io/kakizome-react-2027/)**

## できること

- 指でも、筆圧や傾きの分かるペンでも書けます。とめ・はね・はらい、かすれ、にじみが出ます。
- 半紙・八つ切・半切・全紙など 11 種類の紙と、5 種類の和紙の質感を選べます。
- 下敷きの線(中心線・マス目・縦罫)を敷けます。
- 筆の種類・太さ・向き、力の入りやすさ、墨の濃さ・かすれ・にじみを変えられます。
- 自分の字・入力した文字・画像をお手本にして、薄く見せながらなぞれます。自分の字は筆順も再生できます。
- 名前用の小筆に持ち替えると、名前を書く所が大きくなります。落款の印を作って押せます。
- 書きかけは端末に自動で残ります。作品は PNG で保存・共有でき、背景を透明にもできます。
- 一度開けば、つながっていなくても書けます。「ホーム画面に追加」で、アプリのようにも開けます。
  iPhone と iPad では、ブラウザでの書きかけがホーム画面のアプリに引き継がれないことがあります。

作品や設定は端末の中だけに保存し、どこにも送りません。
アイコンと、文字のお手本に使う毛筆の書体(Yuji Syuku)は Google Fonts から読み込みます。書体は字の範囲ごとに分かれていて、
お手本にする字を含むファイルだけを取り寄せます。入力した文そのものは送りません。

## 使える環境

WebGL2 の使える、おおむね 2023 年以降のブラウザが必要です。

| ブラウザ | 確かめたこと |
| --- | --- |
| Chrome / Edge / Firefox(Mac) | 自動テスト |
| Safari / iPhone / iPad | 同じ系統のエンジン(WebKit)での自動テスト。実機は確認中 |
| Android の Chrome | 画面の大きさを合わせた自動テスト。実機は確認中 |

HTTP で開いても、書く・残す・画像を保存することはできます。ほかのアプリへ直接渡す「共有」と、圏外での利用には HTTPS が必要です。

予定と進み具合は [docs/PLAN.md](docs/PLAN.md) にあります。

## 動かす

Node.js 22.12 以上が必要です。

```sh
npm install
npm run dev
```

## スマホやタブレットで試す

同じ Wi-Fi につないだ端末から開けます。

```sh
npm run dev:lan
```

表示された QR コードを端末で読み取ってください。開発用の証明書を使うため、最初に警告が出ます。

- iPhone / iPad の Safari: 「詳細を表示」→「この Web サイトを閲覧」
- Android の Chrome: 「詳細設定」→「(アドレス)にアクセスする」

`https://…/?debug` を開くと、その端末で使える機能と、筆圧・傾きの値を確かめられます。

> [!WARNING]
> `dev:lan` は、VPN を含むすべてのネットワークに開発サーバーを公開します。信頼できるネットワークでだけ使ってください。

つながらないときは、同じ Wi-Fi か、ゲスト用 Wi-Fi でないか、パソコンのファイアウォール、VPN の順に確かめてください。

`npm run dev:lan-http` は、HTTP で使えない機能の代わりが働くかを確かめるためのものです。

## 開発

`?tune` で書き味の調整、`?gallery` で UI 部品の一覧、`?debug` で端末の診断を開けます。

```sh
npm run check      # 型・lint・単体テスト
npm run build      # 本番ビルド
npx playwright install chromium webkit   # 初回だけ
npm run test:e2e   # ブラウザでのテスト
```

Firefox と、手元の Chrome・Edge でも確かめるには、`npx playwright install firefox` の後に
`E2E_BROWSERS=all npm run test:e2e` を実行します。

## 公開する

`main` に push すると、GitHub Actions が検査とビルドをして GitHub Pages に公開します
([.github/workflows/deploy.yml](.github/workflows/deploy.yml))。初回だけ、リポジトリの Settings → Pages で
Source を「GitHub Actions」にしてください。

ほかの所に置くこともできます。`npm run build` で作られる `dist/` を、そのまま静的なサーバーに置けます。どのパスに置いても動きます。
共有やペンの細かな入力のために、HTTPS で公開してください。`dist/licenses.txt` も必ず一緒に置きます。

## ライセンス

[MIT](LICENSE)。同梱している第三者のソフトウェアは [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を参照してください。
