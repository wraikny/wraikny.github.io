#r "../_lib/Fornax.Core.dll"
#if !FORNAX
#load "../loaders/singlepageloader.fsx"
#load "../loaders/postloader.fsx"
#load "../loaders/pageloader.fsx"
#load "../loaders/globalloader.fsx"
#load "../loaders/aboutloader.fsx"
#endif

#load "./const.fsx"
#load "./listconfig.fsx"
#load "../utils/Pagination.fsx"
#load "../utils/Embeds.fsx"
#load "../utils/HtmlLinks.fsx"

open Html

let injectWebsocketCode (webpage:string) =
    let websocketScript =
        """
    <script type="text/javascript">
        window.addEventListener("load", function () {
          var endpoint = new URL("/websocket", window.location.href);
          endpoint.protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
          var connected = false;
          var websocket = new WebSocket(endpoint.href);
          websocket.onopen = function () { connected = true; };
          websocket.onclose = function () {
            if (connected) window.location.reload();
          };
        }, false);
    </script>
        """
    let head = "<head>"
    let index = webpage.IndexOf head
    webpage.Insert ( (index + head.Length + 1), websocketScript)

let injectGoogleAnalytics (webpage: string) =
    let googleAnalyticsScript = """
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-5BDCQ8TPS1"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());

  gtag('config', 'G-5BDCQ8TPS1');
</script>"""

    let head = "<head>"
    let index = webpage.IndexOf head
    webpage.Insert ( (index + head.Length + 1), googleAnalyticsScript)

let tweetButton =
    div [ Class "x-share-button" ] [
        a [ Href @"https://x.com/share?ref_src=twsrc%5Etfw"
            Class "twitter-share-button"
            HtmlProperties.Custom ("data-lang", "en")
            HtmlProperties.Custom ("data-show-count", "false")
        ] [ !! "Post" ]
        script [ Async true; Src "https://platform.x.com/widgets.js"; CharSet "utf-8" ] []
    ]

let layoutWithClass pageClass (showNavBar: bool) (noIndex: bool) (ctx : SiteContents) active bodyCnt =
    html [ if pageClass <> "" then Class pageClass ] [
        let highlightjs = "10.7.2"

        head [] [
            meta [CharSet "utf-8"]
            meta [Name "viewport"; Content "width=device-width, initial-scale=1"]

            if noIndex then
                meta [Name "robots"; Content "noindex"]

            title [] [!!(
                ctx.TryGetValue<Globalloader.SiteInfo> ()
                |> Option.map (fun si ->
                    if active <> null && active <> "" && active <> "Home"
                    then sprintf "%s - %s" active si.title
                    else si.title
                )
                |> Option.defaultValue ""
            )]
            link [Rel "icon"; Type "image/vnd.microsoft.icon"; Href "/images/favicon/wraikny_favicon.ico"]
            link [Rel "stylesheet"; Href "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css"]

            link [ Rel "preconnect"; Href "https://fonts.googleapis.com" ]
            link [ Rel "preconnect"; Href "https://fonts.gstatic.com"; CrossOrigin "" ]
            link [Rel "stylesheet"; Href "https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400&display=swap"]
            link [Rel "stylesheet"; Href "https://fonts.googleapis.com/css2?family=Noto+Sans+Mono:wght@400&display=swap"]
            link [Rel "stylesheet"; Href "https://unpkg.com/bulma@0.9.1/css/bulma.min.css"]
            link [Rel "stylesheet"; Type "text/css"; Href "/style/style.css"]

            link [Rel "stylesheet"; Href <| sprintf "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/%s/styles/vs2015.min.css" highlightjs]
        ]
        body [] [
            if showNavBar then
                nav [Class "navbar"] [
                    div [Class "container"] [
                    div [Class "navbar-brand"] [
                        // a [Class "navbar-item"; Href "/"] [
                        //   img [Src "/images/bulma.png"; Alt "Logo"]
                        // ]
                        span [Class "navbar-burger burger"; HtmlProperties.Custom ("data-target", "navbarMenu")] [
                        span [] []
                        span [] []
                        span [] []
                        ]
                    ]
                    div [Id "navbarMenu"; Class "navbar-menu"] [
                        yield! ctx.TryGetValues<Pageloader.Page> ()
                        |> Option.defaultValue Seq.empty
                        |> Seq.map (fun p ->
                            let cls = if p.title = active then "navbar-item is-active" else "navbar-item"
                            a [Class cls; Href p.link] [!! p.title ])
                        |> Seq.toList
                        div [ Class "navbar-end" ] [
                            div [ Class "navbar-item" ] [
                                form [ Class "navbar-search"; HtmlProperties.Custom ("action", "/search/"); HtmlProperties.Custom ("method", "get"); HtmlProperties.Custom ("role", "search"); HtmlProperties.Custom ("aria-label", "サイト内検索") ] [
                                    input [ Id "header-search-query"; Type "search"; Name "q"; HtmlProperties.Custom ("placeholder", "Search"); HtmlProperties.Custom ("aria-label", "検索クエリを入力してEnter"); HtmlProperties.Custom ("role", "combobox"); HtmlProperties.Custom ("aria-autocomplete", "list"); HtmlProperties.Custom ("aria-controls", "header-search-suggestions"); HtmlProperties.Custom ("aria-expanded", "false"); HtmlProperties.Custom ("autocomplete", "off") ]
                                    button [ Type "submit"; Class "navbar-search-submit"; HtmlProperties.Custom ("aria-label", "検索する") ] [
                                        i [ Class "fas fa-magnifying-glass"; HtmlProperties.Custom ("aria-hidden", "true") ] []
                                    ]
                                    div [ Id "header-search-suggestions"; Class "search-suggestions"; HtmlProperties.Custom ("role", "listbox"); HtmlProperties.Custom ("aria-label", "検索クエリの補完候補"); HtmlProperties.Custom ("hidden", "") ] []
                                ]
                            ]
                        ]
                    ]
                    ]
                ]
            div [ Class "site-main"; HtmlProperties.Custom ("role", "main") ] bodyCnt
            footer [ Class "site-footer" ] [
                div [ Class "container site-footer-content" ] [
                    p [ Class "site-footer-copyright" ] [ !! (sprintf "© %d wraikny All Rights Reserved." System.DateTime.UtcNow.Year) ]
                    nav [ Class "site-footer-links"; HtmlProperties.Custom ("aria-label", "フッターナビゲーション") ] [
                        a [ Href "/privacy-policy/" ] [ !! "Privacy Policy" ]
                    ]
                ]
                if pageClass = "empty-page" then
                    div [ Class "container footer-color-palette"; Id "footer-color-palette"; HtmlProperties.Custom ("aria-label", "インクのカラーパレット") ] []
                script [ Src <| sprintf "//cdnjs.cloudflare.com/ajax/libs/highlight.js/%s/highlight.min.js" highlightjs] []
                for lang in [ "fsharp"; "csharp" ] do
                    script [Src <| sprintf "//cdnjs.cloudflare.com/ajax/libs/highlight.js/%s/languages/%s.min.js" highlightjs lang] []

                script [] [
                    !! "hljs.highlightAll()"
                ]

                script [ Type "text/javascript"; Src "/js/navbar_burger.js" ] []
                script [ Type "text/javascript"; Src "/js/external_a.js" ] []
                script [ Type "text/javascript"; Src "/js/profile_avatar_shader.js" ] []
                script [ Type "text/javascript"; Src "/js/shader-config.js" ] []
                script [ Type "text/javascript"; Src "/js/background_shader.js" ] []
                if pageClass = "empty-page" then
                    script [ Src "/js/empty-interaction.js" ] []
                script [ Src "/js/search.js"; HtmlProperties.Custom ("defer", "") ] []
            ]
        ]
    ]

let layoutWith showNavBar noIndex ctx active bodyCnt =
    layoutWithClass "" showNavBar noIndex ctx active bodyCnt

let layout (ctx : SiteContents) active bodyCnt = layoutWith true false ctx active bodyCnt

let pageBanner title =
    section [ Class "hero is-info is-small is-bold site-banner" ] [
        div [ Class "hero-body" ] [
            div [ Class "container" ] [
                div [ Class "site-content-width site-banner-content" ] [ h1 [ Class "title" ] [ !! title ] ]
            ]
        ]
    ]

let private profileContent avatarLinksToAbout (profile: Aboutloader.Section) =
    if avatarLinksToAbout then
        profile.Content
            .Replace(
                "<button class=\"profile-avatar-link no-icon\" type=\"button\" aria-label=\"プロフィール画像のアニメーションを切り替える\" aria-pressed=\"false\">",
                "<a class=\"profile-avatar-link no-icon\" href=\"/about\" aria-label=\"Aboutを見る\">")
            .Replace("</button></span>", "</a></span>")
    else
        profile.Content

let profileCard avatarLinksToAbout (profile: Aboutloader.Section) =
    div [ Class "about-section about-profile"; Id profile.Id ] [
        div [ Class "about-detail" ] [
            div [ Class "content" ] [ !! (profileContent avatarLinksToAbout profile) ]
        ]
    ]

let render (ctx : SiteContents) cnt =
    cnt
    |> HtmlElement.ToString
#if WATCH
    |> injectWebsocketCode
#else
    |> injectGoogleAnalytics
#endif

let published (post: Postloader.Post) =
    post.published
    |> Option.defaultValue System.DateTime.Now
    |> fun n -> n.ToString("yyyy-MM-dd")

let postLink (post: Postloader.Post) children =
    post.externalLink
    |> function
    | None ->
        a [ Href post.link ] children
    | Some el ->
        a [ Href el; Target "_blank"; Rel "noopener noreferrer" ] [
            yield! children
            span [] [ !! " " ]
            i [ Class "fas fa-external-link-alt" ] []
        ]


let externalSourceName (url: string) =
    let host = System.Uri(url).Host
    match host with
    | "www.amusement-creators.info" -> "Amusement Creators"
    | "zenn.dev" -> "Zenn"
    | "qiita.com" -> "Qiita"
    | "wraikny.hatenablog.com" -> "はてなブログ"
    | _ -> host

let private projectStatusIcon = function
    | Postloader.Active -> "bolt"
    | Postloader.Released | Postloader.Completed -> "circle-check"
    | Postloader.Finished -> "circle-xmark"
    | Postloader.Archived -> "box-archive"

let projectStatusBadge (post: Postloader.Post) =
    match post.status with
    | None -> []
    | Some status ->
        let key, label = Postloader.statusInfo status
        [ span [ Class ("project-status project-status-" + key)
                 HtmlProperties.Custom ("data-project-status", key) ] [
            i [ Class ("fas fa-" + projectStatusIcon status)
                HtmlProperties.Custom ("aria-hidden", "true") ] []
            !! label
        ] ]

let private resolveThumbnailFit defaultFit (post: Postloader.Post) =
    match List.contains "thumbnail-fit" post.systemTags, List.contains "thumbnail-trim" post.systemTags with
    | true, true -> invalidArg "systemTags" ("Conflicting thumbnail-fit and thumbnail-trim: " + post.file)
    | true, false -> Listconfig.Fit
    | false, true -> Listconfig.Trim
    | false, false -> defaultFit

let private postLayoutWithThumbnail thumbnailStyle thumbnailFit (useSummary: bool) pinned (post: Postloader.Post) =
    let thumbnailFit = if useSummary then resolveThumbnailFit thumbnailFit post else thumbnailFit
    let pageLink =
        post.externalLink |> Option.defaultValue post.link

    let card = if useSummary then a else div
    card [
        Class ((if pinned then "card article pinned-card" else "card article") + (if useSummary then " article-link no-icon" else ""))
        if useSummary then
            Href pageLink
            HtmlProperties.Custom ("aria-label", post.title)
            if post.externalLink.IsSome then
                Target "_blank"
                Rel "noopener noreferrer"
    ] [
        if pinned then
            span [ Class "pinned-badge"; HtmlProperties.Custom ("role", "img")
                   HtmlProperties.Custom ("aria-label", "固定表示"); HtmlProperties.Custom ("title", "固定表示") ] [
                i [ Class "fas fa-thumbtack"; HtmlProperties.Custom ("aria-hidden", "true") ] []
            ]
        match post.thumbnail with
        | Some path ->
            div [Class "card-image"] [
                let thumbnail =
                    let attributes =
                        match thumbnailStyle with
                        | Listconfig.Original -> [ Class "image" ]
                        | Listconfig.AspectRatio (width, height) ->
                            let className =
                                match thumbnailFit with
                                | Listconfig.Fit -> "image post-list-thumbnail"
                                | Listconfig.Trim -> "image post-list-thumbnail post-list-thumbnail-trim"
                            [ Class className
                              HtmlProperties.Custom ("style", sprintf "aspect-ratio: %d / %d" width height) ]
                    figure attributes [ image [Src path] [] ]

                thumbnail
            ]
        | None -> ()

        div [Class "card-content"] [
            div [Class "media"] [
                div [Class "media-content has-image-centered"] [
                    p [Class "title article-title"; ] [
                        if useSummary then
                            !! post.title
                            if post.externalLink.IsSome then
                                span [] [ !! " " ]
                                i [ Class "fas fa-external-link-alt"; HtmlProperties.Custom ("aria-hidden", "true") ] []
                        else
                            postLink post [!! post.title]
                    ]
                    div [ Class "article-meta-row" ] [
                        p [Class "subtitle is-6 article-subtitle"] [ !! (published post) ]
                        yield! projectStatusBadge post
                    ]
                    p [Class "tags"] (
                        post.tags
                        |> List.filter (fun s -> s <> null && s <> "")
                        |> List.map (fun tag ->
                            span [ Class "tag is-primary" ] [ !! tag ]
                        )
                    )
                ]
            ]

            div [Class "content article-body"] [
                match post.description with
                | Some description when useSummary ->
                    !! (Postloader.renderDescription description |> HtmlLinks.withoutLinks)
                | _ ->
                    if not useSummary && Embeds.isProjectLink post.link then
                        match post.description with
                        | Some description -> !! (Postloader.renderDescription description)
                        | None -> ()
                    !! (if useSummary then HtmlLinks.withoutLinks post.summary else post.content)

            ]

            if useSummary then
                match post.externalLink with
                | Some url ->
                    p [Class "is-size-7 has-text-grey article-source"] [
                        !! (sprintf "掲載先： %s" (externalSourceName url))
                    ]
                | None -> ()

            if not useSummary then
                div [Class "content article-footer"] [
                    tweetButton
                ]
        ]
    ]

let postLayout useSummary post =
    postLayoutWithThumbnail Listconfig.Original Listconfig.Fit useSummary false post

let adaptiveGridClass (config: Listconfig.AdaptiveGrid) =
    Listconfig.validateGrid config
    let shape =
        match config.Shape with
        | Listconfig.Square -> "square"
        | Listconfig.Portrait -> "portrait"
    sprintf "adaptive-card-grid card-shape-%s card-columns-%d" shape config.MaxColumns

let private postcardsContentWith pinned (config: Listconfig.Config) (posts: #seq<Postloader.Post>) =
    Listconfig.validate config
    let ordered =
        if pinned then
            let rank post =
                Postloader.pinPriority post
                |> Option.map (fun priority -> 0, priority)
                |> Option.defaultValue (1, 0)
            posts |> Seq.sortWith (fun left right ->
                match compare (rank left) (rank right) with
                | 0 -> compare (published right) (published left)
                | order -> order)
        else posts |> Seq.sortByDescending published
    let psts =
        ordered
        |> Seq.toList
        |> List.map (postLayoutWithThumbnail config.Thumbnail config.ThumbnailFit true pinned)

    match config.Style with
    | Listconfig.Vertical ->
        div [Class "tile is-parent is-vertical"] (
            psts |> List.map (fun card -> div [Class "tile is-child"] [card])
        )
    | Listconfig.Tiles columns ->
        div [ Class "post-list-grid"; HtmlProperties.Custom ("style", sprintf "--list-columns: %d" columns) ] (
            psts |> List.map (fun card -> div [Class "post-list-grid-item"] [card])
        )
    | Listconfig.AdaptiveTiles grid ->
        div [ Class ("post-list-grid " + adaptiveGridClass grid) ] (
            psts |> List.map (fun card -> div [Class "post-list-grid-item"] [card])
        )

let postcardsLayoutWith config posts =
    
    div [Class "container"] [
        section [Class "articles"] [
            div [ Class "site-content-width" ] [
                postcardsContentWith false config posts
            ]
        ]
    ]

let postcardsLayout posts =
    postcardsLayoutWith Listconfig.defaultConfig posts

let pinnedPostcardsLayout posts =
    let config = {
        Listconfig.defaultConfig with
            Style = Listconfig.AdaptiveTiles { Listconfig.defaultAdaptiveGrid with Shape = Listconfig.Portrait }
            Thumbnail = Listconfig.AspectRatio (16, 9)
    }
    section [ Class "container home-pinned"; HtmlProperties.Custom ("aria-label", "固定コンテンツ") ] [
        div [ Class "site-content-width" ] [
            postcardsContentWith true config posts
        ]
    ]

/// A fragment only: no page shell, scripts, analytics, or live-reload connection.
let embeddedCard (post: Postloader.Post) =
    let thumbnailFit = resolveThumbnailFit Listconfig.Fit post
    let description =
        post.description
        |> Option.filter (System.String.IsNullOrWhiteSpace >> not)
        |> Option.defaultWith (fun () -> failwithf "Missing project description: %s" post.file)
    div [ Class "project-embed-card" ] [
        match post.thumbnail with
        | Some src ->
            let imageClass =
                match thumbnailFit with
                | Listconfig.Fit -> "project-embed-image"
                | Listconfig.Trim -> "project-embed-image project-embed-image-trim"
            figure [ Class imageClass ] [
                image [ Src src; Alt ""; HtmlProperties.Custom ("width", "320"); HtmlProperties.Custom ("height", "180") ] []
            ]
        | None -> ()
        h3 [ Class "project-embed-title" ] [
            !! (System.Net.WebUtility.HtmlEncode post.title)
        ]
        div [ Class "project-embed-description content" ] [ !! (Postloader.renderDescription description) ]
    ]

let pagination current total =
    nav [ Class "pagination home-pagination"; HtmlProperties.Custom ("aria-label", "記事一覧のページ") ] [
        if current > 1 then
            a [ Class "pagination-previous"; Href (Pagination.url (current - 1)); Rel "prev" ] [ !! "前へ" ]
        if current < total then
            a [ Class "pagination-next"; Href (Pagination.url (current + 1)); Rel "next" ] [ !! "次へ" ]
        ul [ Class "pagination-list" ] [
            for page in 1 .. total do
                li [] [
                    a [ Class (if page = current then "pagination-link is-current" else "pagination-link")
                        Href (Pagination.url page)
                        HtmlProperties.Custom ("aria-label", sprintf "%dページ目" page)
                        if page = current then HtmlProperties.Custom ("aria-current", "page") ] [ !! (page.ToString()) ]
                ]
        ]
    ]
