#load "layout.fsx"
#load "../utils/AboutSections.fsx"

open Html

let generate (ctx: SiteContents) (_: string) (_: string) =
    let about =
        ctx.TryGetValues<Singlepageloader.SinglePage>()
        |> Option.defaultValue Seq.empty
        |> Seq.find (fun page -> page.file = "contents/about.md")
    let preamble, sections = AboutSections.split about.content
    Layout.layout ctx "About" [
        section [ Class "hero is-info is-small is-bold" ] [
            div [ Class "hero-body" ] [ div [ Class "container" ] [ h1 [ Class "title" ] [ !! "About" ] ] ]
        ]
        div [ Class "container about-container" ] [
            div [ Class "content" ] [ !! preamble ]
            div [ Class "about-sections" ] [
                for section in sections do
                    div [ Class "about-section"; Id section.Id ] [
                        button [ Class "about-card"; HtmlProperties.Custom ("type", "button")
                                 HtmlProperties.Custom ("hidden", "hidden")
                                 HtmlProperties.Custom ("aria-haspopup", "dialog") ] [
                            span [ Class "about-card-title" ] [ !! section.Title ]
                            span [ Class "about-card-preview" ] []
                            span [ Class "about-card-more" ] [ !! "詳しく見る" ]
                        ]
                        div [ Class "about-detail" ] [
                            h2 [ Class "title is-4"; Id (section.Id + "-title") ] [ !! section.Title ]
                            div [ Class "content" ] [ !! section.Content ]
                        ]
                    ]
            ]
        ]
        script [ Src "/js/about.js"; HtmlProperties.Custom ("defer", "defer") ] []
    ] |> Layout.render ctx
