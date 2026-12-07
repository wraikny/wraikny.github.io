#r "_lib/Fornax.Core.dll"

#load "utils/FileContent.fsx"
#load "utils/SinglePageTarget.fsx"

open Config
open System
open System.IO

let singlePagePredicate (_, page) =
    SinglePageTarget.targets |> List.exists (fun x -> x.filename = page)

let postPredicate (projectRoot: string, page: string) =
    let fileName = Path.Combine(projectRoot, page)
    page.Replace('\\', '/').StartsWith("contents/", StringComparison.Ordinal)
    && Path.GetExtension page = ".md"
    && (
        let content = File.ReadAllText fileName
        content.Contains("layout: post")
        && (
            let config = FileContent.getConfig content
            config |> Map.containsKey "externallink" |> not
        )
    )

let staticPredicate (projectRoot: string, page: string) =
    let includedTopDirectories = [|
        "images"
        "js"
        "style"
    |]

    let excludedDirectories = [|
        "_public"
        "_lib"
        "_bin"
        "_obj"
        "_data"
        "_settings"
        ".git"
        ".ionide"
        ".config"
        ".vscode"
    |]

    let excludedFilenames = [|
        "_config.yml"
    |]

    let excludedFileExtentions = [|
        ".sass-cache"
        ".sass-cache"
        ".md"
        ".fsx"
    |]

    let pathItems = page.Split '/'

    includedTopDirectories |> Seq.exists (fun d -> Some d = Array.tryHead pathItems)
    && not (
        pathItems |> Seq.exists (fun d -> Array.contains d excludedDirectories)
        || excludedFilenames |> Seq.exists (Path.GetFileName page |> (=))
        || excludedFileExtentions |> Seq.exists (Path.GetExtension page |> (=))
    )

let postOutputFile (s: string) =
    [|

        for dir in
            Path.GetDirectoryName(s).Split(Path.DirectorySeparatorChar)
            |> Seq.skip 1
        -> dir
        yield Path.ChangeExtension(Path.GetFileName(s), ".html")
    |] |> Path.Combine

let config = {
    Generators = [
        {Script = "staticfile.fsx"; Trigger = OnFilePredicate staticPredicate; OutputFile = SameFileName }
        {Script = "singlepage.fsx"; Trigger = OnFilePredicate singlePagePredicate; OutputFile = Custom postOutputFile }
        {Script = "post.fsx"; Trigger = OnFilePredicate postPredicate; OutputFile = Custom postOutputFile }
        {Script = "about.fsx"; Trigger = Once; OutputFile = NewFileName "about/index.html" }
        {Script = "about.fsx"; Trigger = Once; OutputFile = NewFileName "about.html" }
        {Script = "privacy.fsx"; Trigger = Once; OutputFile = NewFileName "privacy-policy/index.html" }
        {Script = "empty.fsx"; Trigger = Once; OutputFile = NewFileName "empty/index.html" }
        {Script = "index.fsx"; Trigger = Once; OutputFile = MultipleFiles id }
        {Script = "search.fsx"; Trigger = Once; OutputFile = NewFileName "search/index.html" }
        {Script = "search.fsx"; Trigger = Once; OutputFile = NewFileName "search.html" }
        {Script = "searchsuggestions.fsx"; Trigger = Once; OutputFile = NewFileName "search-suggestions.json" }
        {Script = "embed.fsx"; Trigger = Once; OutputFile = MultipleFiles id }
        {Script = "indexgames.fsx"; Trigger = Once; OutputFile = NewFileName "games.html" }
        {Script = "indexworks.fsx"; Trigger = Once; OutputFile = NewFileName "works.html" }
        {Script = "indexlibraries.fsx"; Trigger = Once; OutputFile = NewFileName "libraries.html" }
        {Script = "indexarticles.fsx"; Trigger = Once; OutputFile = NewFileName "articles.html" }
        {Script = "indexgames.fsx"; Trigger = Once; OutputFile = NewFileName "games/index.html" }
        {Script = "indexworks.fsx"; Trigger = Once; OutputFile = NewFileName "works/index.html" }
        {Script = "indexlibraries.fsx"; Trigger = Once; OutputFile = NewFileName "libraries/index.html" }
        {Script = "indexarticles.fsx"; Trigger = Once; OutputFile = NewFileName "articles/index.html" }
    ]
}
