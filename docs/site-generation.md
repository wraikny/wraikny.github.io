# サイト生成の仕様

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

## Homeへの固定表示（systemTags）

`layout: post` のコンテンツには、通常の分類用 `tags` と別に、表示制御用の `systemTags` を任意で指定できる。

```yaml
systemTags: pinned
```

- `pinned` または `pinned-N` を含むコンテンツが1件以上あれば、Homeの1ページ目のProfile直後・通常一覧の前に固定グループを追加する。見出しは表示しない。0件ならグループを出力しない。Profileと固定グループ、固定グループと通常一覧の間隔は、AboutのProfileと詳細カード間と同じ1.5remに揃える。
- 固定グループはGamesと同じCSSによる1〜3列・16：9の画像枠・既定のFit表示・最大4行の説明文を使う。各カードの右上に黄色い三角形と白いFont Awesomeのthumbtackを表示する。固定カードの分類タグは非表示とし、公開日は通常一覧と同じ背景色・枠のないラベルで表示する。
- 固定グループは追加表示であり、通常一覧・カテゴリ一覧からコンテンツを除外しない。通常一覧の並び順・1ページ10件・ページ数は維持する。Homeの2ページ目以降には固定グループを繰り返さない。
- `systemTags` はカンマ区切り。前後の空白・外側の二重引用符・値の大文字小文字を吸収し、重複と空の値を除く。未指定・空なら固定表示しない。将来用の未知の値は保持するが、`pinned` と有効な `pinned-N` 以外で固定表示はしない。
- `systemTags` はカードの分類タグとして表示しない。通常の `tags: pinned` だけでは固定表示しない。既存の遷移先や外部リンクの扱いは変えない。

固定表示を解除するには、対象の `systemTags` から `pinned` と `pinned-N` をすべて削除する。現在はRouteTiles、Grav1t0N Shader、Moonlit City Night Shader、EffFs、AwaitableCoroutine、Altseed2に指定している。

### 固定表示の優先度とサムネイルの上書き

```yaml
systemTags: pinned-0, thumbnail-trim
```

- `pinned-0`、`pinned-1` のように書くと、それだけで固定対象になる。番号の小さいものを先頭へ並べ、同じ番号では通常どおり公開日降順にする。番号なしの `pinned` はすべての番号付きより後に、公開日降順で並べる。通常一覧やカテゴリ一覧の並び順は変えない。
- 複数の `pinned-N` がある場合は最小値を採用する。`pinned` と番号指定が併存する場合も番号を使う。NはInt32範囲の符号付き整数（負数の例は `pinned--1`）。不正な値・範囲外の番号だけでは固定対象にならない。
- `thumbnail-trim` は切り抜き、`thumbnail-fit` は全体表示を指定する。固定グループだけでなくGames・Works・Librariesなどの一覧と、Skillsのポップアップ用埋め込みカードでも上書きし、未指定なら各表示の標準設定を使う。既定値は固定グループ・Games・ポップアップがFit、Works・LibrariesがTrim。
- `thumbnail-trim` と `thumbnail-fit` の同時指定は、どちらかを暗黙に優先せず、対象ファイル名付きの生成エラーにする。
- サムネイルの枠が `Original` の一覧では元画像比率を維持するため、Fit／Trimによる切り抜きは発生しない。詳細ページの画像表示は変更しない。サムネイル用タグだけでは固定対象にならない。

## 一覧の表示設定

`generators/listpage.fsx` はカテゴリ別の一覧ページを生成する。旧 `taglist.fsx` から改名し、タグによる記事の抽出と、設定による描画を分けている。Fornax本体の `config.fsx` とは別に、一覧の設定型・既定値・検証を `generators/listconfig.fsx` に定義する。

`defaultConfig` は `Style = Vertical`、`Thumbnail = Original`、`ThumbnailFit = Fit`。未指定のHome・Articlesは従来の縦並びと画像比率を維持する。Works・Games・Librariesでは各生成スクリプトで以下のように必要なフィールドだけを上書きする。

```fsharp
#load "listpage.fsx"

let config = {
    Listpage.defaultConfig with
        Style = Listconfig.AdaptiveTiles { Listconfig.defaultAdaptiveGrid with Shape = Listconfig.Portrait }
        Thumbnail = Listconfig.AspectRatio (16, 9)
}

let generate (ctx: SiteContents) (projectRoot: string) (page: string) =
    Listpage.generateWith config "Games" Const.Tag.game ctx page
    |> Layout.render ctx
```

- `Vertical`: 従来の縦並び。
- `Tiles n`: 幅769px以上でn列、768px以下で1列のCSS Grid。
- `AdaptiveTiles grid`: CSS Gridが形状プリセットの最小幅に応じて1〜`MaxColumns`列へ自動調整する。
- `Original`: 元画像の比率を使用。
- `AspectRatio (width, height)`: 一覧画像の枠を指定比率に揃える。枠への収め方は `ThumbnailFit` で指定する。
- `ThumbnailFit = Fit`（既定値）: `object-fit: contain` で画像全体を表示する。比率が異なる場合は余白ができる。
- `ThumbnailFit = Trim`: `object-fit: cover` で枠を埋め、はみ出す部分を中央基準で切り抜く。

Works・Librariesは最大3列・16:9の画像枠で `ThumbnailFit = Listconfig.Trim` を指定し、Gamesは既定の `Fit` を使う。`Thumbnail = Original` の場合は枠の比率を固定しないため、`ThumbnailFit` による切り抜きは行わない。詳細ページの画像は変更しない。

列数・サムネイル比率の各値は正の整数に限り、自動列数の最大値は1〜3に制限する。不正な設定では生成を失敗させる。記事の抽出・公開日降順・本文・リンク先は維持する。Home等で設定を指定する場合は `Layout.postcardsLayoutWith config posts` を使用でき、既存の `Layout.postcardsLayout posts` は既定値を使う。

`dotnet fsi build.fsx --target Test.Lists` で設定と描画を検証し、CIの `Check` でも実行する。画面確認は幅320・390・768・1024・1440pxで行う。

## カード比率に応じた列数と説明文の省略

Aboutの詳細カードとGames・Works・Librariesの一覧は、`generators/listconfig.fsx` の `AdaptiveGrid` 設定を共有する。`MaxColumns` は1〜3、`Shape` はカードの形状を近似するプリセットで、サムネイルの比率とは別の設定。

| ページ | 設定場所 | Shape | 最小カード幅の目安 |
| --- | --- | --- | --- |
| About | `generators/about.fsx` の `config` | `Square`（1：1） | 15rem |
| Games | `generators/indexgames.fsx` の `config.Style` | `Portrait`（2：3） | 20rem |
| Works | `generators/indexworks.fsx` の `config.Style` | `Portrait`（2：3） | 20rem |
| Libraries | `generators/indexlibraries.fsx` の `config.Style` | `Portrait`（2：3） | 20rem |

Aboutの設定例:

```fsharp
let config = {
    Listconfig.defaultAdaptiveGrid with
        MaxColumns = 3
        Shape = Listconfig.Square
}
```

Fornaxは `adaptive-card-grid card-shape-square card-columns-3` のようなclass名だけを出力する。CSS Gridの `auto-fit` と `minmax` が利用できる横幅から列数を決め、最大列数を超えず、画面が狭い場合は1列まで減らす。形状の目安はCSSの `.card-shape-square` / `.card-shape-portrait` で調整できる。JSによる寸法測定・ResizeObserver・リサイズイベントでの再計算は行わない。

説明文はAbout・カテゴリ一覧とも最大4行（行高1.5、最大6em）まで表示し、それ以降はCSSで省略する。Aboutの詳細カードは高さ15remに固定する。カテゴリ一覧は画像枠を16：9に揃え、説明文の高さを制限することで長文によるカードの伸びを抑える。タイトル・日付・タグはそのまま表示し、カード内に縦スクロールは追加しない。

これはカードの実寸比率を保証する方式ではなく、説明文の上限と最小幅による近似である。狭い画面や長いタイトルでは比率が目安から外れる場合がある。カードのHTMLと元のdescriptionは全文を保持し、記事ページやAboutのモーダルでは全文を読める。詳細ページ、埋め込みプレビュー、Home・Articlesの説明文は省略の対象外。

JavaScript無効時もカテゴリ一覧の列数調整と説明文の省略は機能する。Aboutは従来どおり全項目の本文を通常表示する。AboutのProfileは常に全列にまたがる。

## スマートフォンでの表示

記事カードのタイトル・日付・タグは内容に応じた高さで表示し、情報欄内に縦スクロールを作らない。長いタイトルは情報欄の幅で折り返す。

本文内の YouTube 埋め込みは最大幅560px、本文幅以下、縦横比16:9で表示する。Instagramなど、別の縦横比を持つ埋め込みにはこの動画用スタイルを適用しない。

表示確認は幅320・390・768・1440pxで行い、一覧・動画付き記事・コード付き記事の情報欄と動画の収まりを確認する。

## 本文の外部リンク

`.article-body` 内のリンクを `document.baseURI` に対して解決し、現在のページと異なるオリジンの HTTP/HTTPS リンクだけを外部扱いにする。同一オリジンの絶対・相対URL、ページ内リンク、メール・電話リンク、解釈できないURLは変更しない。

外部リンクには `target="_blank"` と `rel="noopener noreferrer"` を追加し、既存の `rel` トークンは保持する。`no-icon` クラスがある場合や外部リンクアイコンが既にある場合は、アイコンを追加しない。

`dotnet fsi build.fsx --target Test.JavaScript` で判定と装飾を検証し、CI の `Check` でも実行する。

## 外部記事のメタデータ

`externalLink` を持つ記事（一覧から外部サイトへ直接リンクする記事）では、フロントマターを次の規約で書く。

- `published` はリンク先記事の公開日に揃える（このサイト側で付けた日付ではない）。
- `description` に1〜2文の要約を書く。一覧では本文要約（`<!--more-->` より前）の代わりにこの要約を表示し、あわせてリンク先ホストから判定した掲載先名を表示する。
- `description` は外部記事以外でも指定でき、その場合も一覧の要約として優先される。

## 検索への掲載設定

通常の公開ページには `noindex` を出力しない。`utils/SinglePageTarget.fsx` で `noIndex = true` とした資料ページにだけ `<meta name="robots" content="noindex">` を出力する。

`dotnet fsi build.fsx --target Test.Indexing` で全生成 HTML の設定と検索非掲載ページの出力を検証し、CI の `Check` でも実行する。

## 固定ページ・一覧ページの URL

ナビゲーションの Home は `/` にリンクする。開発用 watch サーバーも `/` で `index.html` を直接配信し、`/index.html` へリダイレクトしない。

`contents/about/` の項目別Markdownから `about.html` と `about/index.html` を生成する。末尾スラッシュ付きの `/about/` はディレクトリの `index.html` で表示し、既存の `/about.html` も維持する。`/about` も GitHub Pages のディレクトリ URL の解決で同じページを表示する。

一覧ページも同じ生成スクリプトを再利用し、以下の両形式を出力する。既存の記事ページの出力パスは維持する。

| ページ | 既存の出力 | 末尾スラッシュ付き URL の出力 |
| --- | --- | --- |
| Articles | `articles.html` | `articles/index.html` |
| Games | `games.html` | `games/index.html` |
| Works | `works.html` | `works/index.html` |
| Libraries | `libraries.html` | `libraries/index.html` |
| プライバシーポリシー | `privacy-policy.html` | `privacy-policy/index.html` |

`generators/about.fsx` はAbout専用の生成処理を使い、本文・共通レイアウト・開発時の更新通知を両方の出力で一致させる。`dotnet fsi build.fsx --target Test.Routes` で生成物の存在と内容の一致を検証し、CI の `Check` でも実行する。

## Homeのページ化とAboutのカード表示

Homeの1ページ目は記事一覧の先頭にAboutと同じProfileカードを表示する。内容は `contents/about/profile.md`、描画は `Layout.profileCard` を共有し、プロフィール画像から `/about` へ移動できる。2ページ目以降にはProfileを繰り返し表示しない。

Homeは公開日降順の一覧を1ページ10件に分割する。1ページ目は `/`、2ページ目以降は `/page/2/` のようなURLに出力する。`utils/Pagination.fsx` で件数とURLを定義し、Fornaxの `MultipleFiles` で必要なページだけを生成する。記事が0件でもHomeは生成し、記事数が増えてもページ数の固定上限は設けない。ページ移動は通常のリンクなのでJavaScript不要。開発サーバーも `/page/2/` と `/page/2` に対応する。

Aboutは `contents/about/` 以下の項目別Markdownで管理する。`utils/AboutSections.fsx` に表示順・見出し・アンカーID・ファイル名を定義し、`loaders/aboutloader.fsx` が各ファイルを読み込む。単一ファイルを見出しで分割する処理は使わない。

| ファイル | 内容 |
| --- | --- |
| `contents/about/profile.md` | Profile・SNSアイコン |
| `contents/about/skills.md` | Personal dev・For workのスキル表 |
| `contents/about/brief-history.md` | 略歴 |
| `contents/about/favorites.md` | 好きなもの |
| `contents/about/links.md` | その他のリンク |

カード用説明の例（`contents/about/skills.md` の先頭）:

```markdown
---
description: 個人開発・業務で使用してきた技術や、開発内容をまとめています。
---

### 個人開発
```

項目の追加・並べ替えは上記の定義を編集する。本文ファイルにはカードの見出しを重複記載せず、小見出しは従来どおりMarkdownで記述する。Skills・Brief History・Favorites・Linkの各ファイルは、先頭にpostと同じ `---` で囲むメタデータを置き、`description:` にカード用の短い説明を指定できる。説明はプレーンテキストとして表示し、メタデータはモーダル本文に含めない。Profileを含め、メタデータのない既存ファイルも読み込める。固定ページとAboutのMarkdown変換設定は `utils/Markdown.fsx` で共有する。項目別のファイル自体は個別ページとして出力しない。URLは `/about`、`/about/`、`/about.html` を維持し、見出し・小見出しへのアンカーも利用できる。

SkillsのPersonal devは「タイトル／概要／使用技術」の表とし、使用技術は ` / ` 区切りにする。詳細ページが存在する項目のタイトルをリンクにする。対象行はホバー・フォーカス時に淡い青でハイライトし、行のクリックでも詳細へ移動できる。

Games・Works・Librariesの記事は、先頭の短い説明を `description:` メタデータで管理する。説明は短いMarkdownとして描画し、リンクやインラインコードを保持する。一覧と埋め込みカードはこの説明を使用し、詳細ページは説明を冒頭に置いてから残りの本文を表示する。本文のHTMLを正規表現で削ってプレビュー文字列を作る処理は使わない。

`config.fsx` に登録した `generators/embed.fsx` が、全対象記事の埋め込み用HTMLを `embeds/games/*.html`、`embeds/works/*.html`、`embeds/libraries/*.html` に生成する。これらはタイトル・サムネイル・説明を含むHTMLフラグメントで、ページのhead・ナビゲーション・フッター・スクリプト・アクセス解析は含めない。対象記事には空でない `description` が必要。

Aboutにはリンク先から埋め込みHTMLへの対応表だけを出力する。Skillsを開く際にHTMLを取得してキャッシュし、ホバーまたはリンクへのフォーカスが一定時間続いた場合にプレビューを表示する。1つのモーダル内で表示枠を再利用し、表示のたびにPopoverの最前面表示を切り替えない。内容を非表示の状態で配置してから表示し、画像枠の比率を予約することでちらつき・表示位置の跳ねを抑える。古い取得結果で別の行のプレビューを上書きしない。

プレビューは画像・タイトル・説明を表示し、公開日とstatusは含めない。モーダルの固定ヘッダーより前面に表示する。

別ページ全体の取得やiframeは使わない。プレビューはポインターを重ねても表示を保ち、Esc・スクロール・モーダル終了時に閉じる。タッチ操作は通常のリンク移動を優先する。取得に失敗しても詳細リンクは使える。JavaScript無効時もタイトルのリンクを使える。

For workは「プログラミング言語（言語／期間／用途）」と「開発内容（開発したもの／期間／使用技術）」の2表に分ける。期間の既存情報を維持し、未記載は「—」とする。Aboutの表は行ごとに白・グレーを交互に表示する。

プライバシーポリシーは `contents/privacy-policy.md` に分離し、`/privacy-policy/`（`/privacy-policy`、`/privacy-policy.html` も対応）で通常表示する。共通フッターにCopyrightとポリシーへのリンクを表示し、Home・About・記事・資料ページから移動できる。

Home・About・Games・Works・Libraries・Articlesは、`.site-content-width` でバナー内側とカードの左右位置・幅を共通化する。バナーの生成も `Layout.pageBanner` を共有し、Aboutと同じ余白を使用する。Home固有の上余白は加えず、Aboutと同じヘッダー直下の間隔に揃える。名前と読み方は一つのグループにまとめ、読み方をグレーで表示する。プロフィール画像は円形とする。Profileは「Profile」の見出しを省いた常時表示の大きいカードとし、X・Instagram・GitHub・BOOTH（Shop）・YouTubeのリンクをFont Awesomeのアイコンでまとめる。メールアドレスは通常のテキストとして表示する。アイコンには `no-icon` を指定し、外部リンクの補助アイコンを重ねない。アイコンのCSSはFont Awesome 6.7.2に固定する。記事本文とAbout本文の外部HTTP(S)リンクは別タブで開き、`noopener noreferrer` と文字サイズの0.8倍の外部リンクアイコンを付ける。残りのセクションはJavaScript対応環境で、カード比率に応じて1〜3列のカードを表示する。カードには見出しと指定した `description` を最大4行で表示する。説明未指定時のみ本文冒頭160文字以内を使用する。右下の角には固定の青い三角形を配置し、カード全体から詳細を開く。画像・表・リストはモーダル内で元の内容を維持する。省略表示の文字量は今後調整可能。

個別コンテンツ下部の共有ボタンは、X Publishが生成する現行形式に合わせて `https://x.com/share` と `https://platform.x.com/widgets.js` を使用し、フォールバック文言も `Post` とする。Xのボタン文書は透明背景でlightのcolor-schemeを使用するため、共有ボタン専用wrapper内のiframeにも `color-scheme: light` を指定する。サイトの `color-scheme: dark` との不一致でブラウザが不透明な白いcanvasを追加することを防ぎ、ボタンの形状をクリップせず透明背景を維持する（[CSS Color Adjustment仕様](https://drafts.csswg.org/css-color-adjust-1/#color-scheme-effect)）。

モーダルは標準の `dialog` を使用し、Font Awesomeの×アイコンのボタン・Esc・背景クリックで閉じる。タイトルと閉じるボタンは同じヘッダー行に配置し、上部の余白を抑える。ボタンには読み上げ用の「閉じる」ラベルを付ける。モーダル表示中は背景をぼかす。通常時は `scrollbar-gutter: stable` で領域を確保し、モーダル表示中はその予約領域を解放して背景とぼかしを画面端まで描画する。表示直前のスクロールバー幅を本文側の余白で補正し、本文・ナビゲーション・フッター内の位置を維持する。背景色を持つ領域は画面端まで広げ、白い帯を残さない。全項目で共通の幅・高さを使用する（幅は最大76rem、高さは最大44rem）。小さい画面では上下に2rem、左右に1remの余白が残るサイズまで縮め、内容量によってモーダルの外寸を変えない。開くと閉じるボタンへフォーカスし、閉じるとカードへ戻す。Tab移動はモーダル内に制限する。スクロールバーは非表示にするが、長い本文のホイール・タッチ・キーボードによるスクロールは維持する。JavaScript無効・`dialog` 未対応環境では全セクションを通常表示する。同じ本文DOMをモーダルへ移動し、全文の二重管理を避ける。資料ページは従来の固定ページ生成のまま。

`Test.Embeds` は全対象記事の説明、HTMLフラグメント、詳細本文の保持を検証する。フラグメントは通常ページのフッター・noindex検証とは分ける。`Test.HomeAbout` は分割境界、全記事の収録、生成URL、About本文とアンカー用IDの保持を検証し、`Check` に含める。画面とモーダル操作は320・390・768・1024・1440px、およびJavaScript無効時に確認する。

開発用 watch サーバーも `about`、`articles`、`games`、`works`、`libraries`、`privacy-policy` の各ページについて、末尾スラッシュの有無の両方を対応する `index.html` に対応付け、公開時と同じ内容を表示する。回帰テストでは6ページすべての出力を比較する。

## 開発時のファイル監視

開発時は .NET 8 以降の SDK を使用し、リポジトリのルートで以下を実行する。

```sh
dotnet fsi build.fsx --target Watch
```

`http://localhost:8080/` で確認し、Ctrl+C で終了する。公開用ビルドは `dotnet fsi build.fsx` を使う。復元・ビルド・テストの依存関係は [ビルド・開発コマンド](build.md) を参照。

### Git 操作による再読み込みの抑止

Fornax 0.15.1 の `dotnet fornax watch` は、`.git/` を再生成から除外していても、別のイベントハンドラーで WebSocket の更新通知と生成器キャッシュの消去を実行する。そのため、`git add` などでブラウザーが再読み込みされる。

プロジェクト内の `tools/FornaxWatch/` は、復元された Fornax 0.15.1 の生成処理と配信サーバーを利用し、監視処理を置き換える。

- `.git/`、`_public/`、`.sass-cache/`、`.ionide/`、`bin/`、`obj/` をパス要素で判定して除外する。除外対象のイベントは再生成・更新通知・キャッシュ消去のいずれも起こさない。
- 作成・変更・削除・名前変更を監視する。名前変更は変更前後のいずれかが監視対象なら処理する。
- 保存時の連続イベントは250msの静止期間を待ってまとめ、再生成を直列に実行する。再生成中の変更は次の再生成で処理する。
- 対象イベントによる再生成の直前にキャッシュを消去し、新しい `SiteContents` で生成する。
- 再生成に成功した後だけ、WebSocket の更新通知を送る。生成物の書き込み自体は通知を発生させない。
- この対応は差分ビルドではなく、対象ファイルの変更時には引き続きサイト全体を再生成する。

Fornax の参照先は `.config/dotnet-tools.json` と同じ 0.15.1 に固定している。更新時には `FornaxWatch.fsproj` の参照先も合わせ、互換性を確認する。NuGet の共有キャッシュ内のパッケージを書き換える必要はない。

監視対象の判定は以下で確認できる。

```sh
dotnet fsi build.fsx --target Test
```

動作確認では、WebSocket 接続後の `git add` で通知・生成物の更新が発生しないことと、記事や CSS の変更で再生成が完了してから通知されることを確認する。

参考: [Fornax 0.15.1 の元の監視実装](https://github.com/ionide/Fornax/blob/b9a1da015125830f900ea890f11765eb6d657082/src/Fornax/Fornax.fs#L70-L88)

## 作品の状態と本文の構成

任意の `status` を一覧・固定カード・詳細カードの付箋風ラベルに使用する。埋め込みプレビューには表示しない。値は `active` / `released` / `completed` / `finished` / `archived`。未指定・空の場合は表示せず、未知の値では生成エラーにする。状態の意味、確認方法、種類別の本文テンプレートは[執筆ガイド](writing-guide.md)を参照。

## 一覧カードのリンク

Home（固定グループ・ページ送り先を含む）、Articles、Games、Works、Librariesの一覧カードは、カード全体を一つの通常の `a.article-link` で構成する。タイトル・画像・説明文・余白のいずれも同じ遷移先を持ち、Tab・Enter・別タブで開く操作をブラウザー標準のリンクとして利用できる。詳細ページのカードとAboutのモーダルを開くカードは変更しない。

内部記事は既存の `link`、外部記事は `externalLink` へ移動する。外部カードだけ `target="_blank"` と `rel="noopener noreferrer"` を付け、外部リンクアイコンはタイトル内に一つ表示する。

一覧のdescriptionはMarkdownをHTML化した後、`utils/HtmlLinks.fsx` でアンカータグだけを外し、リンクのラベル・強調・コード・画像などは保持する。description未指定時のsummaryにも同じ処理を適用し、カード内に別リンクが入らないようにする。元のMarkdown、詳細ページ、埋め込みプレビューのリンクは変更しない。この処理はHTMLサニタイズを目的とせず、リポジトリ内の記述済みコンテンツから一覧内のリンクだけを取り除く。

ホバー時は1px、キーボードフォーカス時は3pxの青いoutlineを表示する。outlineはボックス寸法に影響しないため、選択状態による列幅・カード高さの変化はない。説明文の最大4行の省略表示は従来どおりCSSで行う。
