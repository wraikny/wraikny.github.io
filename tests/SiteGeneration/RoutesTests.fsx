open System.IO

let root = Path.GetFullPath(Path.Combine(__SOURCE_DIRECTORY__, "../.."))
let outputPath relative = Path.Combine(root, "_public", relative)

for page in [ "about"; "articles"; "games"; "works"; "libraries" ] do
    let original = outputPath (page + ".html")
    let directoryIndex = outputPath (page + "/index.html")

    for path in [ original; directoryIndex ] do
        if not (File.Exists path) then
            failwithf "Missing page output: %s" path

    if File.ReadAllBytes original <> File.ReadAllBytes directoryIndex then
        failwithf "%s directory index differs from %s.html" page page

    printfn "PASS: /%s/ has an index.html identical to /%s.html" page page
