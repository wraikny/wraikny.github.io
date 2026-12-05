#load "../../generators/search.fsx"

open System.IO
open System.Text.RegularExpressions
open System.Text.Json

let root = Path.GetFullPath(Path.Combine(__SOURCE_DIRECTORY__, "../.."))
let ctx = SiteContents() |> Globalloader.loader root |> Pageloader.loader root |> Aboutloader.loader root |> Postloader.loader root
let html = Search.generate ctx root ""
let require condition message = if not condition then failwith message
let posts = ctx.TryGetValues<Postloader.Post>() |> Option.get |> Seq.toList
require (Regex.Matches(html, "data-search-title=").Count = posts.Length) "Search must contain each public Post once"
require (html.Contains("role=\"combobox\"") && html.Contains("role=\"listbox\"")) "Search must expose accessible completion controls"
require (html.Contains("/js/search.js")) "Missing search script"
require (html.Contains("data-search-body=")) "Search must index full body text"
require (html.Contains("data-search-menu=\"tag\"") && html.Contains("data-search-menu=\"status\"")) "Tag and status labels must open value dropdowns"
require (not (html.Contains("search-help")) && not (html.Contains("条件を解除"))) "Search should omit the help paragraph and reset control"
require (html.Contains("id=\"search-date-toggle\"") && Regex.Matches(html, "type=\"date\"").Count = 2) "Date must provide two calendar inputs"
require (html.Contains("class=\"page-search-submit\"")) "Search page must have its own magnifying glass submit button"
require (Regex.IsMatch(html, "<button[^>]*class=\"search-query-reset\"[^>]*hidden")) "Query reset button must start hidden until JavaScript detects input"
require (Regex.IsMatch(html, "id=\"search-preview-title\"[^>]*hidden[^>]*>\\s*Error\\s*</p>")) "Error heading must stay hidden for valid draft queries"
require (html.Contains("id=\"search-overflow-toggle\"") && html.Contains("id=\"search-overflow-panel\"")) "Search filters must provide a responsive overflow menu"
require (html.Contains("id=\"search-preview\"") && html.Contains("id=\"search-preview-count\"")) "Draft query count must have a separate preview region"
require (not (html.Contains("search-preview-results"))) "Preview must not render a second result list"
require (Regex.Matches(html, "src=\"/js/search.js\"").Count = 1) "Search must initialize only once"
require (not (html.Contains("hidden/materials/"))) "Search must not expose private reference pages"
require (File.Exists(Path.Combine(root, "_public/search/index.html"))) "Search page must be generated at /search/"
let suggestions = JsonDocument.Parse(File.ReadAllText(Path.Combine(root, "_public/search-suggestions.json")))
require (suggestions.RootElement.GetArrayLength() = posts.Length) "Header suggestion data must contain public Posts only"
for entry in suggestions.RootElement.EnumerateArray() do
    require (entry.EnumerateObject() |> Seq.map (fun prop -> prop.Name) |> Set.ofSeq = set [ "tags"; "status"; "published" ]) "Header metadata should not contain full content or private pages"
let fixture = { posts.Head with title = "Title \"quoted\" & <text>"; content = "<p>Body says &quot;quoted&quot; &amp; more</p>"; description = Some "Description \"quoted\" & more"; tags = [ "tag\"quoted" ] }
let fixtureCtx = SiteContents()
fixtureCtx.Add fixture
let fixtureHtml = Search.generate fixtureCtx root ""
let attribute name = Regex.Match(fixtureHtml, name + "=\"([^\"]*)\"").Groups[1].Value |> System.Net.WebUtility.HtmlDecode
require (attribute "data-search-title" = fixture.title) "Quotes and markup must round-trip through title attributes"
require ((attribute "data-search-description").Contains("\"quoted\" & more")) "Description attributes must preserve quotes and ampersands"
require ((attribute "data-search-body").Trim() = "Body says \"quoted\" & more") "Body quotes must not truncate the attribute or hide later metadata"
require (attribute "data-search-tags" = "tag\"quoted") "Tag metadata must remain intact after quoted body text"
for post in posts do
    require (html.Contains("data-search-published=")) "Missing publication date metadata"
    require (html.Contains(post.externalLink |> Option.defaultValue post.link)) ("Missing content destination: " + post.link)
for path in [ "index.html"; "games/index.html"; "works/index.html"; "libraries/index.html"; "articles/index.html" ] do
    let original = File.ReadAllText(Path.Combine(root, "_public", path))
    require (not (original.Contains("search-controls"))) ("Dedicated search controls must stay on the search page: " + path)
    require (original.Contains("/js/search.js") && original.Contains("id=\"header-search-suggestions\"")) ("Header must load autocomplete: " + path)
    let navbar = Regex.Match(original, "<nav class=\"navbar\">.*?</nav>", RegexOptions.Singleline).Value
    require (navbar.Contains("class=\"navbar-end\"") && navbar.Contains("class=\"navbar-search\"") && navbar.Contains("action=\"/search/\"") && navbar.Contains("name=\"q\"")) ("Header search must submit its query on Enter: " + path)
    require (Regex.IsMatch(navbar, "<button[^>]*type=\"submit\"[^>]*class=\"navbar-search-submit\"[^>]*>\\s*<i[^>]*fa-magnifying-glass")) ("Magnifying glass must be a real submit button: " + path)
    require (not (original.Contains("banner-search"))) "Banner must not contain the header search control"
printfn "PASS: standalone search contains %d public Posts; completion, metadata, private-page exclusion and existing-page isolation" posts.Length
