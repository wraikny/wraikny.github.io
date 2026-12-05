#load "layout.fsx"

open Html
open System.Text.RegularExpressions

let private plainText html =
    let clean = Regex.Replace(html, "<(script|style)\\b[^>]*>.*?</\\1>", " ", RegexOptions.Singleline ||| RegexOptions.IgnoreCase)
    System.Net.WebUtility.HtmlDecode(Regex.Replace(clean, "<[^>]*>", " "))

// Fornax Custom properties are emitted verbatim, including embedded quotes.
let private dataAttribute name value = HtmlProperties.Custom (name, System.Net.WebUtility.HtmlEncode value)

let generate (ctx: SiteContents) (_: string) (_: string) =
    let posts = ctx.TryGetValues<Postloader.Post>() |> Option.defaultValue Seq.empty |> Seq.sortByDescending Layout.published
    Layout.layout ctx "Search" [
        Layout.pageBanner "Search"
        div [ Class "container site-search" ] [
            div [ Class "site-content-width" ] [
                form [ Class "search-controls"; HtmlProperties.Custom ("hidden", ""); HtmlProperties.Custom ("role", "search") ] [
                    div [ Class "search-input-container" ] [
                        input [ Id "search-query"; Type "text"; Name "q"
                                HtmlProperties.Custom ("aria-label", "検索クエリ")
                                HtmlProperties.Custom ("role", "combobox")
                                HtmlProperties.Custom ("aria-autocomplete", "list")
                                HtmlProperties.Custom ("aria-controls", "search-suggestions")
                                HtmlProperties.Custom ("aria-expanded", "false")
                                HtmlProperties.Custom ("aria-describedby", "search-error")
                                HtmlProperties.Custom ("autocomplete", "off")
                                HtmlProperties.Custom ("spellcheck", "false")
                                HtmlProperties.Custom ("placeholder", "body:shader (tag:work OR tag:library)") ]
                        button [ Type "submit"; Class "page-search-submit"; HtmlProperties.Custom ("aria-label", "検索する"); HtmlProperties.Custom ("aria-describedby", "search-error") ] [
                            i [ Class "fas fa-magnifying-glass"; HtmlProperties.Custom ("aria-hidden", "true") ] []
                        ]
                        button [ Type "button"; Class "search-query-reset"; HtmlProperties.Custom ("aria-label", "クエリをリセット"); HtmlProperties.Custom ("title", "クエリをリセット"); HtmlProperties.Custom ("hidden", "") ] [
                            i [ Class "fas fa-xmark"; HtmlProperties.Custom ("aria-hidden", "true") ] []
                        ]
                        div [ Id "search-suggestions"; Class "search-suggestions"; HtmlProperties.Custom ("role", "listbox"); HtmlProperties.Custom ("aria-label", "クエリの補完候補"); HtmlProperties.Custom ("hidden", "") ] []
                    ]
                    div [ Class "search-filter-buttons"; HtmlProperties.Custom ("aria-label", "クエリに条件を追加") ] [
                        for field, icon in [ "tag", "tag"; "status", "circle-dot" ] do
                            button [ Type "button"; Class "button search-filter-button"; HtmlProperties.Custom ("data-search-menu", field); HtmlProperties.Custom ("aria-expanded", "false"); HtmlProperties.Custom ("aria-controls", "search-value-menu") ] [
                                i [ Class ("fas fa-" + icon); HtmlProperties.Custom ("aria-hidden", "true") ] []
                                span [] [ !! (field.Substring(0, 1).ToUpperInvariant() + field.Substring(1)) ]
                                i [ Class "fas fa-chevron-down"; HtmlProperties.Custom ("aria-hidden", "true") ] []
                            ]
                        for field, icon in [ "title", "heading"; "description", "align-left"; "body", "file-lines" ] do
                            button [ Type "button"; Class "button search-filter-button"; HtmlProperties.Custom ("data-search-field", field); HtmlProperties.Custom ("aria-label", field + "条件を追加") ] [
                                i [ Class ("fas fa-" + icon); HtmlProperties.Custom ("aria-hidden", "true") ] []
                                span [] [ !! (field.Substring(0, 1).ToUpperInvariant() + field.Substring(1)) ]
                            ]
                        button [ Type "button"; Class "button search-filter-button"; Id "search-date-toggle"; HtmlProperties.Custom ("aria-expanded", "false"); HtmlProperties.Custom ("aria-controls", "search-date-panel") ] [
                            i [ Class "fas fa-calendar-days"; HtmlProperties.Custom ("aria-hidden", "true") ] []
                            span [] [ !! "Date" ]
                        ]
                        button [ Type "button"; Class "button search-filter-button search-overflow-toggle"; Id "search-overflow-toggle"; HtmlProperties.Custom ("aria-label", "その他の検索補助機能"); HtmlProperties.Custom ("aria-expanded", "false"); HtmlProperties.Custom ("aria-controls", "search-overflow-panel"); HtmlProperties.Custom ("hidden", "") ] [
                            i [ Class "fas fa-ellipsis"; HtmlProperties.Custom ("aria-hidden", "true") ] []
                        ]
                    ]
                    div [ Id "search-overflow-panel"; Class "search-overflow-panel"; HtmlProperties.Custom ("role", "group"); HtmlProperties.Custom ("aria-label", "その他の検索補助機能"); HtmlProperties.Custom ("hidden", "") ] []
                    div [ Id "search-value-menu"; Class "search-value-menu"; HtmlProperties.Custom ("role", "group"); HtmlProperties.Custom ("aria-label", "タグ・状態を選択"); HtmlProperties.Custom ("hidden", "") ] []
                    div [ Id "search-date-panel"; Class "search-date-panel"; HtmlProperties.Custom ("hidden", "") ] [
                        label [] [
                            span [] [ !! "開始日" ]
                            input [ Type "date"; Id "search-since"; HtmlProperties.Custom ("aria-label", "公開日の開始日") ]
                        ]
                        label [] [
                            span [] [ !! "終了日" ]
                            input [ Type "date"; Id "search-until"; HtmlProperties.Custom ("aria-label", "公開日の終了日") ]
                        ]
                    ]
                    div [ Id "search-preview"; Class "search-preview"; HtmlProperties.Custom ("aria-label", "入力中の検索プレビュー"); HtmlProperties.Custom ("hidden", "") ] [
                        p [ Id "search-preview-title"; Class "search-preview-title"; HtmlProperties.Custom ("hidden", "") ] [ !! "Error" ]
                        p [ Id "search-error"; Class "search-error"; HtmlProperties.Custom ("role", "alert"); HtmlProperties.Custom ("hidden", "") ] []
                        p [ Id "search-preview-count"; HtmlProperties.Custom ("role", "status"); HtmlProperties.Custom ("aria-live", "polite") ] []
                    ]
                    p [ Class "search-count"; HtmlProperties.Custom ("role", "status"); HtmlProperties.Custom ("aria-live", "polite") ] []
                ]
                noscript [] [ p [] [ !! "検索にはJavaScriptが必要です。以下の一覧からもコンテンツを閲覧できます。" ] ]
                p [ Class "search-empty"; HtmlProperties.Custom ("hidden", "") ] [ !! "該当するコンテンツはありません。検索条件を変更してください。" ]
                div [ Class "post-list-grid search-results" ] [
                    for post in posts do
                        let description = post.description |> Option.map Postloader.renderDescription |> Option.defaultValue post.summary |> plainText
                        div [ Class "post-list-grid-item search-result"
                              dataAttribute "data-search-title" post.title
                              dataAttribute "data-search-description" description
                              dataAttribute "data-search-body" (plainText post.content)
                              dataAttribute "data-search-tags" (String.concat "," post.tags)
                              HtmlProperties.Custom ("data-search-published", post.published |> Option.map (fun date -> date.ToString("yyyy-MM-dd")) |> Option.defaultValue "")
                              HtmlProperties.Custom ("data-search-status", post.status |> Option.map (Postloader.statusInfo >> fst) |> Option.defaultValue "none") ] [
                            Layout.postLayout true post
                        ]
                ]
            ]
        ]
    ] |> Layout.render ctx
