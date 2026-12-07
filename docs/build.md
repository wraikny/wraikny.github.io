# ビルド・開発コマンド

.NET 8 以降の SDK と NuGet に接続できる環境を用意し、リポジトリのルートで実行する。
`build.fsx` は FAKE 6.2.0 のパッケージをバージョン固定で参照し、`dotnet fsi` から実行する。FAKE のグローバルツールは不要。

`Test.JavaScript` と `Check` には Node.js 22 以降も必要。npm パッケージのインストールは不要で、Node.js 標準のテストランナーを使用する。

```sh
dotnet fsi build.fsx --target Restore
dotnet fsi build.fsx
dotnet fsi build.fsx --target Watch
```

引数なしでは公開用サイトを `_public/` に生成する。`Watch` は開発用サーバーを `http://localhost:8080/` で起動し、Ctrl+C で終了する。

## 同じLANのスマートフォンから確認する

Watchは `0.0.0.0` で待ち受けるため、PC自身の `http://localhost:8080/` と、同じLAN内の端末からの両方でアクセスできる。スマートフォンでは `localhost` ではなく `http://<PCのLAN内IPv4アドレス>:8080/` を開く。PCのアドレスは `ipconfig` で確認する。

自動更新用のWebSocketは閲覧中のホスト・ポートへ接続する。初回の接続に失敗した場合は再読み込みせず、接続済みのサーバーから切断された場合だけページを再読み込みする。

Windowsファイアウォールで遮断される場合は、管理者PowerShellで次のルールを追加する。プライベートネットワークの同一サブネットからのTCP 8080だけを許可する。

```powershell
New-NetFirewallRule -Name "Fornax-LAN-8080" -DisplayName "Fornax LAN 8080" `
  -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8080 `
  -Profile Private -RemoteAddress LocalSubnet
```

ネットワークのプロファイルがPublicの場合、このルールは適用されない。ゲストWi-Fiなどで端末間の通信が禁止されている場合も接続できない。検証後にルールを外す場合は、管理者PowerShellで `Remove-NetFirewallRule -Name "Fornax-LAN-8080"` を実行する。

Publicを維持する場合は、上のPrivate用ルールの代わりに、実行ファイルとインターフェイスも限定した次のルールを使用できる。リポジトリのルートで管理者PowerShellを開き、`InterfaceAlias` は対象のLAN接続名に合わせる。

```powershell
$watchProgram = (Resolve-Path 'tools/FornaxWatch/bin/Debug/net8.0/FornaxWatch.exe').Path
New-NetFirewallRule -Name "Fornax-LAN-8080" -DisplayName "Fornax LAN 8080" `
  -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8080 `
  -Profile Public -RemoteAddress LocalSubnet -InterfaceAlias 'イーサネット' `
  -Program $watchProgram
```

サーバーの待受設定を変更した場合は、起動中のWatchを終了してから `dotnet fsi build.fsx --target Watch` で再起動する。

## ターゲット

| ターゲット | 処理 | 先に実行するターゲット |
| --- | --- | --- |
| `Restore.Tools` | `.config/dotnet-tools.json` の固定バージョンのツールを復元 | なし |
| `Restore` | watch ランナーのプロジェクトを復元 | `Restore.Tools` |
| `Build`（既定） | `dotnet fornax build` で公開用サイトを生成 | `Restore` |
| `Watch.Build` | watch ランナーをビルド | `Restore` |
| `Watch` | ビルド済みの watch ランナーを起動 | `Watch.Build` |
| `Test` | 監視対象判定の回帰テストを実行 | `Watch.Build` |
| `Test.Routes` | 生成したページの URL と互換出力を検証 | `Build` |
| `Test.Indexing` | 公開・検索非掲載ページの `noindex` を検証 | `Build` |
| `Test.Lists` | 一覧設定・列数・画像比率・抽出と並び順を検証 | `Restore.Tools` |
| `Test.HomeAbout` | Homeの静的ページ化・Aboutの本文保持を検証 | `Build` |
| `Test.Embeds` | プロジェクトの説明・埋め込みHTML・詳細本文を検証 | `Build` |
| `Test.Search` | 単独検索ページの公開データ・入力UI・ヘッダー検索を検証 | `Build` |
| `Test.JavaScript` | 外部リンク、Profile shader、検索クエリ・補完・UI操作を検証 | なし |
| `Check` | 公開用ビルドとテストを実行 | `Build`、`Test`、`Test.Routes`、`Test.Indexing`、`Test.Lists`、`Test.HomeAbout`、`Test.Embeds`、`Test.Search`、`Test.JavaScript` |
| `Clean` | `_public/`、`.sass-cache/`、watch ランナーの `bin/`・`obj/` を削除 | なし |

```sh
dotnet fsi build.fsx --list
dotnet fsi build.fsx --target Test
dotnet fsi build.fsx --target Check
dotnet fsi build.fsx --target Clean
```

ターゲットの依存関係は FAKE が解決し、同じ実行内では共有する依存ターゲットを一度だけ実行する。子コマンドはスクリプトのあるリポジトリルートで実行し、終了コードが非ゼロならターゲットを失敗させる。

## 構成

| 場所 | 役割 |
| --- | --- |
| `build.fsx` | 開発・ビルド・テストの共通エントリーポイント |
| `.config/dotnet-tools.json` | Fornax のバージョン固定 |
| `tools/FornaxWatch/` | Git 操作による不要な再読み込みを抑止する watch ランナー |
| `tests/FornaxWatch/` | watch ランナーの監視対象判定テスト |
| `tests/SiteGeneration/` | 生成物のルーティング回帰テスト |
| `tests/JavaScript/` | ブラウザー JavaScript の回帰テスト |
| `config.fsx`、`loaders/`、`generators/`、`utils/` | Fornax のサイト生成処理 |
| `contents/`、`images/`、`js/`、`style/` | サイトのコンテンツと静的アセット |
| `.github/workflows/gh-pages.yml` | `Check` を実行してから `_public/` を公開 |

公開用生成と開発用生成の違い、監視対象の仕様は [サイト生成の仕様](site-generation.md) を参照。

## CI

PRの作成・更新・再オープン時と、`master` への push 時に .NET 8・Node.js 22 環境で `dotnet fsi build.fsx --target Check` を実行する。

Deployは `master` への push 時だけ実行し、ビルドとテストが成功した場合に `_public/` を `publish` ブランチへ公開する。PRではビルドとテストまでを実行し、公開は行わない。

参考: [GodotWithFSharp の build.fsx](https://github.com/wraikny/GodotWithFSharp/blob/master/build.fsx) の FAKE コンテキスト初期化、ターゲット定義、CLI 実行、既定ターゲットの構成を参考に、このサイトで必要な処理を定義している。
