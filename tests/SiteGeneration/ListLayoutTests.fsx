#load "../../generators/listpage.fsx"

open System

let post title date tags thumbnail : Postloader.Post = {
    file = "contents/" + title + ".md"
    link = "/" + title + ".html"
    title = title
    published = Some date
    tags = tags
    systemTags = []
    status = None
    content = "<p>Full fixture content</p>"
    summary = "<p>Fixture summary</p>"
    thumbnail = thumbnail
    externalLink = None
    description = None
}

let older = post "Older fixture" (DateTime(2020, 1, 1)) [ "work" ] (Some "/images/example.jpg")
let newer = post "Newer fixture" (DateTime(2024, 1, 1)) [ "game" ] None
let render config posts = Layout.postcardsLayoutWith config posts |> HtmlElement.ToString
let require text (html: string) =
    if not (html.Contains(text: string)) then failwithf "Missing rendered content: %s" text
let forbid text (html: string) =
    if html.Contains(text: string) then failwithf "Unexpected rendered content: %s" text

let vertical = render Listpage.defaultConfig [ older; newer ]
forbid "project-status" vertical
for value, icon in [ "active", "bolt"; "released", "circle-check"; "completed", "circle-check"
                     "finished", "circle-xmark"; "archived", "box-archive" ] do
    let status = Postloader.parseStatus (Some value)
    let _, label = Postloader.statusInfo status.Value
    let fixture = { older with status = status }
    let listHtml = render Listpage.defaultConfig [ fixture ]
    let row = System.Text.RegularExpressions.Regex.Match(listHtml, "<div class=\"article-meta-row\">.*?</div>", System.Text.RegularExpressions.RegexOptions.Singleline).Value
    require ("data-project-status=\"" + value + "\"") row
    require (Layout.published fixture) row
    forbid ("on " + Layout.published fixture) row
    let pinnedHtml = Layout.pinnedPostcardsLayout [ fixture ] |> HtmlElement.ToString
    require "article-meta-row" pinnedHtml
    require "article-subtitle" pinnedHtml
    require (Layout.published fixture) pinnedHtml
    forbid ("on " + Layout.published fixture) pinnedHtml
    for html in [ listHtml; pinnedHtml; Layout.postLayout false fixture |> HtmlElement.ToString ] do
        require ("data-project-status=\"" + value + "\"") html
        require label html
        require ("class=\"fas fa-" + icon + "\"") html
        require "aria-hidden=\"true\"" html
        if html.IndexOf("fas fa-" + icon) >= html.LastIndexOf(label) then
            failwith "Status icon must precede the label"
    let embedHtml = Layout.embeddedCard { fixture with description = Some "Status fixture" } |> HtmlElement.ToString
    forbid "project-status" embedHtml
    forbid "article-subtitle" embedHtml
    forbid (Layout.published fixture) embedHtml
let embedWithoutStatus = Layout.embeddedCard { older with description = Some "Date fixture" } |> HtmlElement.ToString
forbid (Layout.published older) embedWithoutStatus
forbid "project-status" embedWithoutStatus
if Postloader.parseStatus None <> None || Postloader.parseStatus (Some " \"\" ") <> None then
    failwith "Optional project status must preserve legacy posts"
if Postloader.parseStatus (Some " \"RELEASED\" ") <> Some Postloader.Released then
    failwith "Status must accept quoted case-insensitive metadata"
let invalidStatus =
    try Postloader.parseStatus (Some "<script>unknown</script>") |> ignore; false
    with :? ArgumentException -> true
if not invalidStatus then failwith "Unknown project status must fail clearly"
require "tile is-parent is-vertical" vertical
forbid "post-list-grid" vertical
forbid "post-list-thumbnail" vertical
require "Fixture summary" vertical
forbid "Full fixture content" vertical
if vertical.IndexOf(newer.title) >= vertical.IndexOf(older.title) then
    failwith "Publication order changed"

for columns in [ 1; 2; 3; 4 ] do
    let config = { Listpage.defaultConfig with Style = Listconfig.Tiles columns }
    let html = render config [ older; newer ]
    require "post-list-grid" html
    require (sprintf "--list-columns: %d" columns) html
    require older.link html
    require newer.link html
    forbid "post-list-thumbnail" html

let thumbnailConfig = {
    Listpage.defaultConfig with Thumbnail = Listconfig.AspectRatio (16, 9)
}
let adaptive = {
    Listpage.defaultConfig with
        Style = Listconfig.AdaptiveTiles { MaxColumns = 3; Shape = Listconfig.Portrait }
}
let adaptiveHtml = render adaptive [ older; newer ]
require "adaptive-card-grid" adaptiveHtml
require "card-columns-3" adaptiveHtml
require "card-shape-portrait" adaptiveHtml
forbid "data-card-grid" adaptiveHtml
forbid "--list-columns" adaptiveHtml
for columns in [ 1; 2; 3 ] do
    let html = render { adaptive with Style = Listconfig.AdaptiveTiles { MaxColumns = columns; Shape = Listconfig.Square } } [ older; newer ]
    require (sprintf "card-columns-%d" columns) html
    require "card-shape-square" html
let longDescription = String.replicate 200 "Long description. " + "End of description."
let longHtml = render adaptive [ { older with description = Some longDescription } ]
require "End of description." longHtml // CSS, not the generator, truncates the visible text.
forbid "adaptive-card-grid" (Layout.postLayout false older |> HtmlElement.ToString)
let thumbnailHtml = render thumbnailConfig [ older ]
if Listpage.defaultConfig.ThumbnailFit <> Listconfig.Fit then
    failwith "Default thumbnail fit must preserve the whole image"
require "tile is-parent is-vertical" thumbnailHtml
require "post-list-thumbnail" thumbnailHtml
require "aspect-ratio: 16 / 9" thumbnailHtml
forbid "post-list-thumbnail-trim" thumbnailHtml
let trimConfig = { thumbnailConfig with ThumbnailFit = Listconfig.Trim }
require "post-list-thumbnail-trim" (render trimConfig [ older ])
let forceTrim = { older with systemTags = [ "thumbnail-trim" ] }
let forceFit = { older with systemTags = [ "thumbnail-fit" ] }
require "post-list-thumbnail-trim" (render thumbnailConfig [ forceTrim ])
forbid "post-list-thumbnail-trim" (render trimConfig [ forceFit ])
require "post-list-thumbnail-trim" (Layout.pinnedPostcardsLayout [ forceTrim ] |> HtmlElement.ToString)
forbid "post-list-thumbnail-trim" (Layout.pinnedPostcardsLayout [ forceFit ] |> HtmlElement.ToString)
forbid "post-list-thumbnail" (render Listpage.defaultConfig [ forceTrim ])
forbid "post-list-thumbnail" (Layout.postLayout false forceTrim |> HtmlElement.ToString)
let conflicting = { older with systemTags = [ "thumbnail-fit"; "thumbnail-trim" ] }
let conflictRejected =
    try render thumbnailConfig [ conflicting ] |> ignore; false
    with :? ArgumentException -> true
if not conflictRejected then failwith "Conflicting thumbnail overrides must fail clearly"
forbid "post-list-thumbnail" (render trimConfig [ newer ])
forbid "post-list-thumbnail" (render { trimConfig with Thumbnail = Listconfig.Original } [ older ])
forbid "post-list-thumbnail" (render thumbnailConfig [ newer ])
forbid "post-list-thumbnail" (Layout.postLayout false older |> HtmlElement.ToString)

let context = SiteContents()
context.Add older
context.Add newer
let categoryHtml =
    Listpage.generateWith { thumbnailConfig with Style = Listconfig.Tiles 2 } "Works" "work" context ""
    |> HtmlElement.ToString
require older.title categoryHtml
forbid newer.title categoryHtml
require "--list-columns: 2" categoryHtml

for config in [
    { Listpage.defaultConfig with Style = Listconfig.Tiles 0 }
    { Listpage.defaultConfig with Style = Listconfig.Tiles -1 }
    { adaptive with Style = Listconfig.AdaptiveTiles { MaxColumns = 0; Shape = Listconfig.Portrait } }
    { adaptive with Style = Listconfig.AdaptiveTiles { MaxColumns = 4; Shape = Listconfig.Portrait } }
    { Listpage.defaultConfig with Thumbnail = Listconfig.AspectRatio (0, 9) }
    { Listpage.defaultConfig with Thumbnail = Listconfig.AspectRatio (16, -1) }
] do
    let rejected =
        try
            render config [] |> ignore
            false
        with :? ArgumentException -> true
    if not rejected then failwith "Invalid list configuration was accepted"

let external =
    { newer with
        externalLink = Some "https://zenn.dev/wraikny/articles/example"
        description = Some "Fixture external description" }
let externalHtml = render Listpage.defaultConfig [ external ]
require "Fixture external description" externalHtml
require "掲載先： Zenn" externalHtml
forbid "Fixture summary" externalHtml

printfn "PASS: default layout, configurable columns, thumbnail ratio and fit/trim, filtering, ordering, invalid settings, and external description"
