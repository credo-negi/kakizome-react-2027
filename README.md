# 書き初め

スマホからペンタブレットまで、本格的な書き初めを楽しめる Web アプリです。**開発中です。** 字は書けますが、墨のかすれ・にじみ、保存、共有はまだありません。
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

## ライセンス

[MIT](LICENSE)。同梱している第三者のソフトウェアは [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) を参照してください。
