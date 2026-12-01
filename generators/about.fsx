#load "layout.fsx"

open Html
open System.Text.RegularExpressions
open System.Text.Json

let generate (ctx: SiteContents) (_: string) (_: string) =
    let sections =
        ctx.TryGetValues<Aboutloader.Section>()
        |> Option.defaultValue Seq.empty
        |> Seq.toList
    let content = sections |> List.map (fun section -> section.Content) |> String.concat "\n"
    let links =
        Regex.Matches(content, "class=\"skill-detail-link\" href=\"([^\"]+)\"")
        |> Seq.cast<Match>
        |> Seq.map (fun link -> link.Groups[1].Value)
        |> Set.ofSeq
    let previews =
        ctx.TryGetValues<Postloader.Post>()
        |> Option.defaultValue Seq.empty
        |> Seq.filter (fun post -> links.Contains post.link && Embeds.isProjectLink post.link)
        |> Seq.map (fun post -> post.link, Embeds.url post.link)
        |> dict
    Layout.layout ctx "About" [
        section [ Class "hero is-info is-small is-bold" ] [
            div [ Class "hero-body" ] [ div [ Class "container" ] [ h1 [ Class "title" ] [ !! "About" ] ] ]
        ]
        div [ Class "container about-container" ] [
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
                            if not profile then
                                h2 [ Class "title is-4"; Id (section.Id + "-title") ] [ !! section.Title ]
                            div [ Class "content" ] [ !! section.Content ]
                        ]
                    ]
            ]
        ]
        script [ Type "application/json"; Id "skill-preview-paths" ] [ !! (JsonSerializer.Serialize previews) ]
        script [ Src "/js/about.js"; HtmlProperties.Custom ("defer", "defer") ] []
    ] |> Layout.render ctx
