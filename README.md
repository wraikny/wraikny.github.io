# wraikny.github.io

wraikny のポートフォリオサイト（https://wraikny.github.io/）のソースコードです。
F# の静的サイトジェネレータ [Fornax](https://github.com/ionide/Fornax) で生成しています。

## ドキュメント

- [ビルド・開発コマンド](docs/build.md)
- [サイト生成の仕様](docs/site-generation.md)
- [外部依存の一覧と更新手順](docs/dependencies.md)

## 構成

| 場所 | 役割 |
| --- | --- |
| `build.fsx` | 開発・ビルド・テストの共通エントリーポイント |
| `config.fsx`、`loaders/`、`generators/`、`utils/` | Fornax のサイト生成処理 |
| `contents/`、`images/`、`js/`、`style/` | サイトのコンテンツと静的アセット |
| `tests/` | 生成物・JavaScript・watch ランナーの回帰テスト |
| `.github/workflows/` | master への push 時に Check を実行して GitHub Pages へ公開 |

## ライセンス

コードは MIT License（[LICENSE](LICENSE)）で公開しています。
記事・画像などのコンテンツの著作権は著者（wraikny）に帰属します。
