#r "../_lib/Fornax.Core.dll"
#load "../utils/AboutSections.fsx"
#load "../utils/Markdown.fsx"

open System.IO

type Section = { Id: string; Title: string; Content: string }

let loader (projectRoot: string) (siteContent: SiteContents) =
    for target in AboutSections.targets do
        let content = File.ReadAllText(Path.Combine(projectRoot, target.Filename)) |> Markdown.render
        siteContent.Add({ Id = target.Id; Title = target.Title; Content = content }: Section)
    siteContent
