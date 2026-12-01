#load "layout.fsx"
#load "../utils/AboutSections.fsx"

open Html
open System.Net
open System.Text.RegularExpressions
open System.Text.Json

let generate (ctx: SiteContents) (_: string) (_: string) =
    let about =
        ctx.TryGetValues<Singlepageloader.SinglePage>()
        |> Option.defaultValue Seq.empty
        |> Seq.find (fun page -> page.file = "contents/about.md")
    let preamble, sections = AboutSections.split about.content
    let links =
        Regex.Matches(about.content, "class=\"skill-detail-link\" href=\"([^\"]+)\"")
        |> Seq.cast<Match>
        |> Seq.map (fun link -> link.Groups[1].Value)
        |> Set.ofSeq
    let previews =
        ctx.TryGetValues<Postloader.Post>()
        |> Option.defaultValue Seq.empty
        |> Seq.filter (fun post -> links.Contains post.link)
        |> Seq.map (fun post ->
            let summaryHtml = Regex.Replace(post.summary, "<a\\b[^>]*class=\"button\"[^>]*>More</a>", "")
            let text =
                post.description |> Option.defaultValue (Regex.Replace(summaryHtml, "<[^>]+>", " "))
                |> WebUtility.HtmlDecode
                |> fun text -> Regex.Replace(text, "\\s+", " ").Trim()
            let summary = if text.Length > 180 then text.Substring(0, 180) + "…" else text
            post.link, {| title = post.title; summary = summary; thumbnail = post.thumbnail |> Option.defaultValue "" |})
        |> dict
    Layout.layout ctx "About" [
        section [ Class "hero is-info is-small is-bold" ] [
            div [ Class "hero-body" ] [ div [ Class "container" ] [ h1 [ Class "title" ] [ !! "About" ] ] ]
        ]
        div [ Class "container about-container" ] [
            div [ Class "content" ] [ !! preamble ]
            div [ Class "about-sections" ] [
                for section in sections do
                    let profile = section.Id = "profile"
                    div [ Class (if profile then "about-section about-profile" else "about-section"); Id section.Id ] [
                        if not profile then
                            button [
                                Class "about-card"
                                HtmlProperties.Custom ("type", "button")
                                HtmlProperties.Custom ("hidden", "hidden")
                                HtmlProperties.Custom ("aria-haspopup", "dialog")
                            ] [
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
        script [ Type "application/json"; Id "skill-previews" ] [ !! (JsonSerializer.Serialize previews) ]
        script [ Src "/js/about.js"; HtmlProperties.Custom ("defer", "defer") ] []
    ] |> Layout.render ctx
