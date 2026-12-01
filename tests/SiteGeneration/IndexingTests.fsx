#load "../../utils/SinglePageTarget.fsx"

open System.IO
open System.Text.RegularExpressions

let root = Path.GetFullPath(Path.Combine(__SOURCE_DIRECTORY__, "../..", "_public"))
let excludedPages =
    SinglePageTarget.targets
    |> List.filter (fun page -> page.noIndex)
    |> List.map (fun page -> Path.ChangeExtension(page.filename.Substring("contents/".Length), ".html"))
    |> Set.ofList

for page in excludedPages do
    if not (File.Exists(Path.Combine(root, page))) then
        failwithf "Missing search-excluded page: %s" page

let pages = Directory.GetFiles(root, "*.html", SearchOption.AllDirectories)
            |> Array.filter (fun path -> not (Path.GetRelativePath(root, path).Replace('\\', '/').StartsWith("embeds/")))
if pages.Length = 0 then failwith "No generated HTML pages found"

for page in pages do
    let relative = Path.GetRelativePath(root, page).Replace('\\', '/')
    let hasNoIndex =
        Regex.IsMatch(
            File.ReadAllText page,
            """<meta\b(?=[^>]*\bname=["']robots["'])(?=[^>]*\bcontent=["'][^"']*\bnoindex\b)[^>]*>""",
            RegexOptions.IgnoreCase)
    if hasNoIndex <> excludedPages.Contains relative then
        failwithf "Incorrect noindex setting: %s" relative

printfn "PASS: indexing settings verified for %d pages, including %d search-excluded pages" pages.Length excludedPages.Count
