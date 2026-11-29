open System.IO

let root = Path.GetFullPath(Path.Combine(__SOURCE_DIRECTORY__, "../.."))
let outputPath relative = Path.Combine(root, "_public", relative)

let original = outputPath "about.html"
let directoryIndex = outputPath "about/index.html"

for path in [ original; directoryIndex ] do
    if not (File.Exists path) then
        failwithf "Missing About page output: %s" path

if File.ReadAllBytes original <> File.ReadAllBytes directoryIndex then
    failwith "About directory index differs from about.html"

printfn "PASS: /about/ has an index.html identical to /about.html"
