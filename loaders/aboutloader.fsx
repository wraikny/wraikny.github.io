#r "../_lib/Fornax.Core.dll"
#load "../utils/AboutSections.fsx"
#load "../utils/Markdown.fsx"
#load "../utils/FileContent.fsx"

open System.IO
open System.Text.RegularExpressions

type Section = { Id: string; Title: string; Content: string; Description: string option }

let parseSource (source: string) =
    let source = source.TrimStart('\uFEFF')
    if source.StartsWith("---\n") || source.StartsWith("---\r\n") then
        let header = Regex.Match(source, "\\A---\\r?\\n.*?\\r?\\n---(?:\\r?\\n|\\z)", RegexOptions.Singleline)
        if not header.Success then invalidArg "source" "About front matter must end with ---."
        let description =
            FileContent.getConfig header.Value
            |> Map.tryFind "description"
            |> Option.map (fun value -> value.Trim().Trim('"'))
            |> Option.filter (System.String.IsNullOrWhiteSpace >> not)
        description, source.Substring(header.Length)
    else None, source

let loader (projectRoot: string) (siteContent: SiteContents) =
    for target in AboutSections.targets do
        let description, body = File.ReadAllText(Path.Combine(projectRoot, target.Filename)) |> parseSource
        siteContent.Add({ Id = target.Id; Title = target.Title; Content = Markdown.render body; Description = description }: Section)
    siteContent
