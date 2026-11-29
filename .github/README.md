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

## 記事の探索・生成仕様

- `loaders/postloader.fsx` は、渡された `projectRoot` を基準に `contents/` 以下の Markdown だけを再帰的に探索する。
- リポジトリ直下、`.git/`、`_public/`、静的アセットのディレクトリなど、`contents/` の外側は記事ローダーの探索対象にしない。
- 記事の生成対象判定も `contents/` 以下に限定し、ローダーの探索範囲と一致させる。
- 記事を識別するパスの `contents/` プレフィックスは保持する。公開 URL では従来どおりこれを除く。例: `contents/articles/example.md` → `/articles/example.html`。
- メタデータ・本文・一覧への掲載・外部リンク記事の扱い、および固定ページの対象定義は維持する。

確認には、変更前後の生成物の内容を比較する。また、`contents/` 外に記事形式の Markdown を置いても読み込み・生成されないことと、作業ディレクトリが異なっていても `projectRoot` 内の記事を読めることを確認する。

この限定は記事の探索・生成対象に対するもので、Fornax 自体のファイル監視や全体再生成の動作は変更しない。
