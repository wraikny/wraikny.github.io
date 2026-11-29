#load "../../tools/FornaxWatch/WatchPolicy.fs"

open System.IO

let root = Path.Combine(Path.GetTempPath(), "fornax-policy-tests")

for relativePath in [ ".git/index"; ".git/objects/ab/cd"; ".git/index.lock"; ".GIT/HEAD"; "_public/index.html"; ".sass-cache/cache"; ".ionide/cache"; "tools/FornaxWatch/bin/Debug/app.dll"; "tools/FornaxWatch/obj/project.assets.json" ] do
    if WatchPolicy.shouldHandle root (Path.Combine(root, relativePath)) then
        failwithf "Excluded path accepted: %s" relativePath

for relativePath in [ "contents/articles/example.md"; "style/style.css"; "images/example.png"; "generators/layout.fsx"; "config.fsx"; ".github/README.md"; "docs/site-generation.md"; "images/.git-logo.png" ] do
    if not (WatchPolicy.shouldHandle root (Path.Combine(root, relativePath))) then
        failwithf "Source path excluded: %s" relativePath

if WatchPolicy.shouldHandle root (Path.Combine(root, "..", "outside.md")) then
    failwith "Path outside project accepted"

printfn "PASS: Git metadata and outputs excluded; site sources included"
