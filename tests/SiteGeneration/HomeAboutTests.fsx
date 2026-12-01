#load "../../generators/index.fsx"
#load "../../utils/AboutSections.fsx"

open System.IO
open System.Text.RegularExpressions
open System.Text.Json

let check condition message = if not condition then failwith message
for count in [ 0; 1; 9; 10; 11; 50; 101 ] do
    let items = [ 1 .. count ]
    let pages = Pagination.pages 10 items
    check (List.concat pages = items) "Pagination lost, duplicated, or reordered items"
    check (pages.Length = max 1 ((count + 9) / 10)) "Incorrect page count"
    check (pages |> List.forall (fun page -> page.Length <= 10)) "Page exceeds limit"
    check (count = 0 || pages |> List.forall (not << List.isEmpty)) "Empty archive page"
check (Pagination.url 1 = "/" && Pagination.outputPath 2 = "page/2/index.html") "Page URL changed"
let preamble, sections = AboutSections.split "intro<h2 id=\"one\">A &amp; B</h2><p>one</p><h2 id=\"two\">Two</h2><h3>Child</h3><p>two</p>"
check (preamble = "intro" && sections.Length = 2) "Heading split failed"
check (sections[0].Title = "A & B" && sections[0].Id = "one") "Heading metadata lost"
check (sections[1].Content = "<h3>Child</h3><p>two</p>") "Section content modified"

let root = Path.GetFullPath(Path.Combine(__SOURCE_DIRECTORY__, "../.."))
let context =
    SiteContents()
    |> Globalloader.loader root
    |> Pageloader.loader root
    |> Postloader.loader root
    |> Singlepageloader.loader root
let expected = Index.generate context root ""
let mutable cardCount = 0
for index, (path, html) in List.indexed expected do
    let actual = File.ReadAllText(Path.Combine(root, "_public", path))
    check (actual = html) ("Generated Home page differs: " + path)
    let count = Regex.Matches(html, "class=\"card article\"").Count
    check (count <= Pagination.pageSize) "Home renders too many cards"
    cardCount <- cardCount + count
    check (html.Contains("aria-current=\"page\"")) "Missing current page indication"
    check (index > 0 || not (html.Contains("rel=\"prev\""))) "First page has previous link"
    check (index < expected.Length - 1 || not (html.Contains("rel=\"next\""))) "Last page has next link"
let posts = context.TryGetValues<Postloader.Post>() |> Option.get |> Seq.length
check (cardCount = posts) "Archive does not contain every post exactly once"
let about = File.ReadAllText(Path.Combine(root, "_public/about.html"))
check (File.ReadAllText(Path.Combine(root, "_public/about/index.html")) = about) "About alias differs"
let source = context.TryGetValues<Singlepageloader.SinglePage>() |> Option.get |> Seq.find (fun p -> p.file = "contents/about.md")
let _, aboutSections = AboutSections.split source.content
for section in aboutSections do
    check (about.Contains(section.Content)) ("About content lost: " + section.Title)
check (Regex.Matches(about, "class=\"about-card\"").Count = aboutSections.Length - 1) "Profile must be a large visible card"
check (about.Contains("class=\"about-section about-profile\"")) "Missing profile card"
for brand in [ "x-twitter"; "instagram"; "github" ] do
    check (about.Contains("fa-brands fa-" + brand)) ("Missing profile social icon: " + brand)
check (not (about.Contains("Googleアナリティクスサービス利用規約"))) "Privacy policy should live on its own page"
let privacy = File.ReadAllText(Path.Combine(root, "_public/privacy-policy/index.html"))
check (privacy.Contains("Googleアナリティクスサービス利用規約")) "Privacy policy content missing"
let skills = aboutSections |> List.find (fun section -> section.Id = "skills")
check (Regex.Matches(skills.Content, "<table>").Count = 3) "Skills must have one personal and two work tables"
for link in Regex.Matches(skills.Content, "class=\"skill-detail-link\" href=\"([^\"]+)\"") do
    check (File.Exists(Path.Combine(root, "_public", link.Groups[1].Value.TrimStart('/')))) "Broken skill detail link"
check (not (skills.Content.Contains("fa-info-circle"))) "Skills should link the overview text, not an icon"
let json = Regex.Match(about, "<script[^>]*id=\"skill-previews\"[^>]*>(.*?)</script>", RegexOptions.Singleline)
check json.Success "Missing skill preview data"
let previews = JsonDocument.Parse(json.Groups[1].Value)
check (previews.RootElement.EnumerateObject() |> Seq.length = 7) "Missing linked-page previews"
previews.Dispose()
for path in Directory.GetFiles(Path.Combine(root, "_public"), "*.html", SearchOption.AllDirectories) do
    let html = File.ReadAllText path
    check (html.Contains("class=\"site-footer\"") && html.Contains("href=\"/privacy-policy/\"")) ("Missing common footer: " + path)
for path in Directory.GetFiles(Path.Combine(root, "_public/hidden"), "*.html", SearchOption.AllDirectories) do
    check (not (File.ReadAllText(path).Contains("/js/about.js"))) "About enhancement leaked into private material page"
printfn "PASS: %d static Home pages / %d posts; About content, skill tables, privacy page, footer, and aliases" expected.Length posts
