#load "../../generators/layout.fsx"

open System.IO
open System.Text.RegularExpressions

let check condition message = if not condition then failwith message
let root = Path.GetFullPath(Path.Combine(__SOURCE_DIRECTORY__, "../.."))
let ctx = Postloader.loader root (SiteContents())
let projects =
    ctx.TryGetValues<Postloader.Post>() |> Option.get
    |> Seq.filter (fun post -> Embeds.isProjectLink post.link) |> Seq.toList
let output = Path.Combine(root, "_public")
for post in projects do
    let description = post.description |> Option.defaultWith (fun () -> failwithf "Missing description: %s" post.file)
    check (not (System.String.IsNullOrWhiteSpace description)) "Empty project description"
    let html = File.ReadAllText(Path.Combine(output, Embeds.outputPath post.link))
    check (html = (Layout.embeddedCard post |> HtmlElement.ToString)) ("Embedded HTML differs: " + post.link)
    for forbidden in [ "<html"; "<script"; "<iframe"; "site-footer"; "googletagmanager"; "showPopover" ] do
        check (not (html.Contains forbidden)) ("Unexpected page content in fragment: " + post.link)
    let rendered = Postloader.renderDescription description
    check (html.Contains rendered) "Description markup lost in embed"
    let detail = File.ReadAllText(Path.Combine(output, post.link.TrimStart('/')))
    check (detail.Contains rendered && detail.Contains post.content) "Detail introduction or body lost"
    match post.thumbnail with
    | Some src ->
        check (File.Exists(Path.Combine(output, src.TrimStart('/')))) ("Missing thumbnail: " + src)
        check (html.Contains("project-embed-image-trim") = List.contains "thumbnail-trim" post.systemTags) ("Thumbnail system tag ignored in embed: " + post.link)
    | None -> ()
let fixture = projects |> List.find (fun post -> post.thumbnail.IsSome)
for tags, trim in [ [], false; [ "thumbnail-fit" ], false; [ "thumbnail-trim" ], true ] do
    let html = Layout.embeddedCard { fixture with systemTags = tags } |> HtmlElement.ToString
    check (html.Contains("project-embed-image-trim") = trim) "Embed thumbnail mode must honor overrides and default to Fit"
    check (html.Contains("width=\"320\"") && html.Contains("height=\"180\"")) "Embed thumbnail must retain its reserved frame"
let withoutImage = Layout.embeddedCard { fixture with thumbnail = None; systemTags = [ "thumbnail-trim" ] } |> HtmlElement.ToString
check (not (withoutImage.Contains("<figure"))) "Thumbnail override must not create an image when none exists"
let conflictRejected =
    try Layout.embeddedCard { fixture with systemTags = [ "thumbnail-fit"; "thumbnail-trim" ] } |> ignore; false
    with :? System.ArgumentException -> true
check conflictRejected "Conflicting embed thumbnail overrides must fail clearly"
check (Directory.GetFiles(Path.Combine(output, "embeds"), "*.html", SearchOption.AllDirectories).Length = projects.Length) "Incorrect embed count"
let doFs = File.ReadAllText(Path.Combine(output, "embeds/libraries/do.fs.html"))
check (doFs.Contains("<code>InlineIfLambda</code>")) "Inline code must survive description rendering"
let boxUi = File.ReadAllText(Path.Combine(output, "embeds/libraries/altseed2-boxui.html"))
check (boxUi.Contains("href=\"https://altseed.github.io/\"")) "Description links must survive embedding"
printfn "PASS: %d project descriptions and HTML fragments; complete detail content and Markdown formatting" projects.Length
