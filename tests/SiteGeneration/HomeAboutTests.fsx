#load "../../generators/index.fsx"

open System.IO
open System.Text.RegularExpressions
open System.Text.Json

let check condition message = if not condition then failwith message
let metadata, body = Aboutloader.parseSource "---\r\ndescription: \"Summary: <text> & 日本語\"\r\n---\r\n\r\n### Details\r\nBody"
check (metadata = Some "Summary: <text> & 日本語" && body = "\r\n### Details\r\nBody") "About front matter must preserve the body and quoted description"
check (Aboutloader.parseSource "Legacy body" = (None, "Legacy body")) "Legacy About sections must remain supported"
check (Aboutloader.parseSource "---\ndescription: \n---\nBody" = (None, "Body")) "Empty description should use the fallback"
let invalidHeader =
    try Aboutloader.parseSource "---\ndescription: Missing closing delimiter" |> ignore; false
    with :? System.ArgumentException -> true
check invalidHeader "Unclosed About metadata must fail clearly"
for count in [ 0; 1; 9; 10; 11; 50; 101 ] do
    let items = [ 1 .. count ]
    let pages = Pagination.pages 10 items
    check (List.concat pages = items) "Pagination lost, duplicated, or reordered items"
    check (pages.Length = max 1 ((count + 9) / 10)) "Incorrect page count"
    check (pages |> List.forall (fun page -> page.Length <= 10)) "Page exceeds limit"
    check (count = 0 || pages |> List.forall (not << List.isEmpty)) "Empty archive page"
check (Pagination.url 1 = "/" && Pagination.outputPath 2 = "page/2/index.html") "Page URL changed"

let root = Path.GetFullPath(Path.Combine(__SOURCE_DIRECTORY__, "../.."))
let context =
    SiteContents()
    |> Globalloader.loader root
    |> Pageloader.loader root
    |> Postloader.loader root
    |> Singlepageloader.loader root
    |> Aboutloader.loader root
let expected = Index.generate context root ""
let mutable cardCount = 0
for index, (path, html) in List.indexed expected do
    let actual = File.ReadAllText(Path.Combine(root, "_public", path))
    check (actual = html) ("Generated Home page differs: " + path)
    let count = Regex.Matches(html, "class=\"card article\"").Count
    let profileIndex = html.IndexOf("class=\"about-section about-profile\"")
    if index = 0 then
        check (profileIndex >= 0 && profileIndex < html.IndexOf("class=\"articles\"")) "Home profile must precede the post list"
        check (html.Contains("class=\"profile-avatar-link no-icon\" href=\"/about\"")) "Home avatar must link to /about"
        check (not (html.Contains("/js/about.js"))) "Home profile must not initialize About modals"
    else
        check (profileIndex = -1) "Archive pages must not repeat the introductory profile"
    check (count <= Pagination.pageSize) "Home renders too many cards"
    cardCount <- cardCount + count
    check (html.Contains("aria-current=\"page\"")) "Missing current page indication"
    check (index > 0 || not (html.Contains("rel=\"prev\""))) "First page has previous link"
    check (index < expected.Length - 1 || not (html.Contains("rel=\"next\""))) "Last page has next link"
let posts = context.TryGetValues<Postloader.Post>() |> Option.get |> Seq.length
check (cardCount = posts) "Archive does not contain every post exactly once"
let about = File.ReadAllText(Path.Combine(root, "_public/about.html"))
check (File.ReadAllText(Path.Combine(root, "_public/about/index.html")) = about) "About alias differs"
let aboutSections = context.TryGetValues<Aboutloader.Section>() |> Option.get |> Seq.toList
check (aboutSections |> List.map (fun section -> section.Id) = [ "profile"; "skills"; "brief-history"; "favorites"; "link" ]) "About order or incoming anchors changed"
check (not (File.Exists(Path.Combine(root, "contents/about.md")))) "About content must be managed per section"
for target in AboutSections.targets do
    check (File.Exists(Path.Combine(root, target.Filename))) ("Missing About source: " + target.Filename)
    let output = Path.Combine(root, "_public/about", Path.ChangeExtension(Path.GetFileName(target.Filename), ".html"))
    check (not (File.Exists output)) "About section source leaked into standalone pages"
for section in aboutSections do
    check (about.Contains(section.Content)) ("About content lost: " + section.Title)
    match section.Description with
    | Some description when section.Id <> "profile" ->
        let label = Regex.Escape(section.Title + "の詳細を表示")
        let card = Regex.Match(about, "<button[^>]*aria-label=\"" + label + "\"[^>]*>.*?</button>", RegexOptions.Singleline).Value
        check (card.Contains(System.Net.WebUtility.HtmlEncode description)) ("Card description missing: " + section.Title)
    | _ -> ()
check (not (about.Contains("about-card-more"))) "Corner markers should replace the old card CTA"
check (Regex.Matches(about, "class=\"about-card\"").Count = aboutSections.Length - 1) "Profile must be a large visible card"
check (about.Contains("class=\"about-section about-profile\"")) "Missing profile card"
check (not (about.Contains("id=\"profile-title\""))) "Profile card should not repeat a Profile heading"
for brand in [ "x-twitter"; "instagram"; "github"; "youtube" ] do
    check (about.Contains("fa-brands fa-" + brand)) ("Missing profile social icon: " + brand)
check (not (about.Contains("Googleアナリティクスサービス利用規約"))) "Privacy policy should live on its own page"
let privacy = File.ReadAllText(Path.Combine(root, "_public/privacy-policy/index.html"))
check (privacy.Contains("Googleアナリティクスサービス利用規約")) "Privacy policy content missing"
let skills = aboutSections |> List.find (fun section -> section.Id = "skills")
check (Regex.Matches(skills.Content, "<table>").Count >= 3) "Skills must retain personal and work tables"
let personal = Regex.Match(skills.Content, "<table>.*?</table>", RegexOptions.Singleline).Value
check (Regex.Matches(personal, "<th>(.*?)</th>") |> Seq.cast<Match> |> Seq.map (fun cell -> cell.Groups[1].Value) |> Seq.toList = [ "タイトル"; "概要"; "使用技術" ]) "Personal dev column order changed"
for row in Regex.Matches(personal, "<tr>(.*?)</tr>", RegexOptions.Singleline) do
    let cells = Regex.Matches(row.Groups[1].Value, "<td>(.*?)</td>", RegexOptions.Singleline)
    if cells.Count > 0 then
        check (cells.Count = 3) "Personal dev row has missing columns"
        check (not (cells[2].Value.Contains("、"))) "Technologies must be separated by slashes"
        check (not (cells[1].Value.Contains("skill-detail-link"))) "Project links belong in the first (title) column"
for link in Regex.Matches(skills.Content, "class=\"skill-detail-link\" href=\"([^\"]+)\"") do
    check (File.Exists(Path.Combine(root, "_public", link.Groups[1].Value.TrimStart('/')))) "Broken skill detail link"
check (not (skills.Content.Contains("fa-info-circle"))) "Skills should link the title text, not an icon"
let json = Regex.Match(about, "<script[^>]*id=\"skill-preview-paths\"[^>]*>(.*?)</script>", RegexOptions.Singleline)
check json.Success "Missing skill preview data"
let previews = JsonDocument.Parse(json.Groups[1].Value)
let expectedPreviews =
    Regex.Matches(skills.Content, "class=\"skill-detail-link\" href=\"([^\"]+)\"")
    |> Seq.cast<Match> |> Seq.map (fun link -> link.Groups[1].Value)
    |> Seq.filter Embeds.isProjectLink |> Set.ofSeq
check (previews.RootElement.EnumerateObject() |> Seq.length = expectedPreviews.Count) "Missing linked-page previews"
for preview in previews.RootElement.EnumerateObject() do
    let path = preview.Value.GetString()
    check (path = Embeds.url preview.Name) "About must refer to the generated HTML fragment"
    check (File.Exists(Path.Combine(root, "_public", path.TrimStart('/')))) "Missing embedded card"
previews.Dispose()
for path in Directory.GetFiles(Path.Combine(root, "_public"), "*.html", SearchOption.AllDirectories) do
    if not (Path.GetRelativePath(Path.Combine(root, "_public"), path).Replace('\\', '/').StartsWith("embeds/")) then
        let html = File.ReadAllText path
        check (html.Contains("class=\"site-footer\"") && html.Contains("href=\"/privacy-policy/\"")) ("Missing common footer: " + path)
for path in Directory.GetFiles(Path.Combine(root, "_public/hidden"), "*.html", SearchOption.AllDirectories) do
    check (not (File.ReadAllText(path).Contains("/js/about.js"))) "About enhancement leaked into private material page"
printfn "PASS: %d static Home pages / %d posts; About content, skill tables, privacy page, footer, and aliases" expected.Length posts
