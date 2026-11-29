# wraikny.github.io

## Restore

```sh
dotnet tool restore
```

## Serve

```sh
dotnet fornax watch
```

## 静的アセットの出力仕様

- `images/`、`js/`、`style/` 以下の静的ファイルを、相対パスと内容を保持して `_public/` 以下へコピーする。
- 例: `style/style.css` は `_public/style/style.css` に出力する。
- `config.fsx` の `staticPredicate` で対象ディレクトリを指定する。既存のファイル・ディレクトリの除外条件は維持する。
- Markdown と F# スクリプトは静的コピーの対象にせず、既存のページ生成方法を維持する。

確認には、生成物のない状態から `dotnet fornax build` を実行し、CSS の出力と内容の一致、および既存の HTML・画像・JavaScript の出力が変わらないことを確認する。
