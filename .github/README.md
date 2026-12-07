# wraikny.github.io

wraikny のポートフォリオサイト（https://wraikny.github.io/）のソースコードです。
F# の静的サイトジェネレータ [Fornax](https://github.com/ionide/Fornax) で生成しています。

## Restore

```sh
dotnet fsi build.fsx --target Restore
```

## Serve

```sh
dotnet fsi build.fsx --target Watch
```

## ドキュメント

- [ビルド・開発コマンド](../docs/build.md)
- [サイト生成の仕様](../docs/site-generation.md)
- [検索・絞り込み](../docs/search.md)
- [サイトの配色とガラス調の表示](../docs/theme.md)
- [背景shader](../docs/background-shader.md)
- [背景shaderの性能対策](../docs/background-shader-performance.md)
- [作品・ゲーム・ライブラリの執筆ガイド](../docs/writing-guide.md)

## 構成

| 場所 | 役割 |
| --- | --- |
| `build.fsx` | 開発・ビルド・テストの共通エントリーポイント |
| `config.fsx`、`loaders/`、`generators/`、`utils/` | Fornax のサイト生成処理 |
| `contents/`、`images/`、`js/`、`style/` | サイトのコンテンツと静的アセット |
| `tests/` | 生成物・JavaScript・watch ランナーの回帰テスト |
| `.github/workflows/` | CIでCheckを実行し、masterへのpush時にGitHub Pagesへ公開 |

## ドキュメントの配置方針

このリポジトリのREADMEは `.github/README.md` を使用し、ルートには置きません。詳細な仕様・調査・開発手順は `docs/` に記載し、READMEからリンクします。エージェント向けの作業ルールは [AGENTS.md](../AGENTS.md) を参照してください。

## ライセンス

コードは MIT License（[LICENSE](../LICENSE)）で公開しています。
記事・画像などのコンテンツの著作権は著者（wraikny）に帰属します。
