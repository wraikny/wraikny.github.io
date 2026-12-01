# 外部依存の一覧と更新手順

サイト生成と表示に関わる外部依存の一覧。バージョンを上げたときはこの表も更新する。
最終確認: 2026-12-01

## CDN（`generators/layout.fsx` で読み込み）

| 依存 | バージョン | 配信元 | 更新方法 |
| --- | --- | --- | --- |
| Font Awesome | 5.15.4 | use.fontawesome.com | URL のバージョンを書き換える。6.x はアイコン名・クラスに変更があるため別途移行作業とする |
| Bulma | 0.9.4 | unpkg | URL のバージョンを書き換える。1.x は CSS 変数化とダークモード等の変更が大きいため別途移行作業とする |
| highlight.js | 11.9.0 | cdnjs | `layout.fsx` の `highlightjs` の値を書き換える（CSS・本体・言語ファイル共通） |
| Google Fonts（Noto Sans JP / Noto Sans Mono） | 指定なし | fonts.googleapis.com | フォントファミリー単位の配信で、バージョン固定の仕組みがない |

## ビルド時（.NET）

| 依存 | バージョン | 場所 | 更新方法 |
| --- | --- | --- | --- |
| Fornax | 0.15.1 | `.config/dotnet-tools.json` と `_lib/Fornax.Core.dll`（0.15.1.0） | ツールマニフェストを更新し、DLL も対応版に差し替える |
| Markdig | 0.18.0 | `_lib/Markdig.dll`（バージョンは DLL のメタデータから特定） | DLL を差し替えて Check で生成結果を比較する。単体テストがないため差し替えは慎重に行う |
| FAKE | 6.2.0 | `build.fsx` のパッケージ参照 | `build.fsx` の参照バージョンを書き換える |
| .NET SDK | 8.0.x | CI（`.github/workflows/gh-pages.yml`） | setup-dotnet の `dotnet-version` を書き換える |
| Node.js | 22.x | CI（同上） | setup-node の `node-version` を書き換える |

## GitHub Actions

`actions/checkout` v5、`actions/setup-dotnet` v5、`actions/setup-node` v7、`peaceiris/actions-gh-pages` v4。
`.github/dependabot.yml` で github-actions と nuget（.NET ツールマニフェスト）を週次で監視する。

## 残っている作業（#20 のフォローアップ）

- Font Awesome 6.x、Bulma 1.x へのメジャー移行（表示確認を伴うため別 PR）
- CDN 読み込みへの SRI（integrity）の付与、またはセルフホスト化の検討
- Markdig の更新（DLL 差し替えと生成結果の比較）
