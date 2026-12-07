open System.IO

let root = Path.GetFullPath(Path.Combine(__SOURCE_DIRECTORY__, "../.."))
let outputPath relative = Path.Combine(root, "_public", relative)

for page in [ "index"; "about"; "articles"; "games"; "works"; "libraries"; "privacy-policy"; "search"; "empty" ] do
    let html = File.ReadAllText(outputPath (page + ".html"))
    if not (System.Text.RegularExpressions.Regex.IsMatch(html, """<a\b[^>]*\bhref="/"[^>]*>\s*Home\s*</a>""")) then
        failwithf "Home navigation does not link to / in %s.html" page

printfn "PASS: Home navigation links to / on all main pages"

for page in [ "about"; "articles"; "games"; "works"; "libraries"; "privacy-policy"; "search"; "empty" ] do
    let original = outputPath (page + ".html")
    let directoryIndex = outputPath (page + "/index.html")

    for path in [ original; directoryIndex ] do
        if not (File.Exists path) then
            failwithf "Missing page output: %s" path

    if File.ReadAllBytes original <> File.ReadAllBytes directoryIndex then
        failwithf "%s directory index differs from %s.html" page page

    printfn "PASS: /%s/ has an index.html identical to /%s.html" page page
