#load "layout.fsx"

let generate (ctx: SiteContents) (_: string) (_: string) =
    ctx.TryGetValues<Postloader.Post>()
    |> Option.defaultValue Seq.empty
    |> Seq.filter (fun post -> Embeds.isProjectLink post.link)
    |> Seq.map (fun post -> Embeds.outputPath post.link, (Layout.embeddedCard post |> HtmlElement.ToString))
    |> Seq.toList
