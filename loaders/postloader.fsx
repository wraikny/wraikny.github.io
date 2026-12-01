#r "../_lib/Fornax.Core.dll"
#r "../_lib/Markdig.dll"

#load "../utils/FileContent.fsx"

open System
open System.IO
open Markdig

type ProjectStatus = Active | Released | Completed | Finished | Archived

let statusInfo = function
    | Active -> "active", "active"
    | Released -> "released", "released"
    | Completed -> "completed", "completed"
    | Finished -> "finished", "finished"
    | Archived -> "archived", "archived"

type Post = {
    file: string
    link : string
    title: string
    // author: string option
    published: DateTime option
    tags: string list
    systemTags: string list
    status: ProjectStatus option
    content: string
    summary: string
    thumbnail: string option
    externalLink: string option
    description: string option
}

let contentDir = "contents"

let private markdownPipeline =
    MarkdownPipelineBuilder()
        .UseAbbreviations()
        .UseAutoIdentifiers()
        .UseCitations()
        .UseCustomContainers()
        .UseDefinitionLists()
        .UseEmphasisExtras()
        .UseFigures()
        .UseFooters()
        .UseFootnotes()
        .UseGridTables()
        .UseMathematics()
        .UseMediaLinks()
        .UsePipeTables()
        .UseListExtras()
        .UseTaskLists()
        .UseDiagrams()
        .UseAutoLinks()
        .UseGenericAttributes()
        .Build()

/// Descriptions are short Markdown introductions, shared by lists, details and embeds.
let renderDescription description = Markdown.ToHtml(description, markdownPipeline)

///`fileContent` - content of page to parse. Usually whole content of `.md` file
///returns HTML version of content of the page
let private getContent (fileContent : string) link =
    let summary, content = FileContent.getContent fileContent link

    Markdown.ToHtml(summary, markdownPipeline),
    Markdown.ToHtml(content, markdownPipeline)

let private trimString (str : string) =
    str.Trim().TrimEnd('"').TrimStart('"')

let parseStatus value =
    value
    |> Option.bind (fun value ->
        match (trimString value).ToLowerInvariant() with
        | "" -> None
        | "active" -> Some Active
        | "released" -> Some Released
        | "completed" -> Some Completed
        | "finished" -> Some Finished
        | "archived" -> Some Archived
        | unknown -> invalidArg "status" ("Unknown project status: " + unknown))

let parseSystemTags config =
    config
    |> Map.tryFind "systemtags"
    |> Option.map (fun value ->
        (trimString value).Split(',')
        |> Array.map (fun tag -> tag.Trim().ToLowerInvariant())
        |> Array.filter (System.String.IsNullOrWhiteSpace >> not)
        |> Array.distinct
        |> Array.toList)
    |> Option.defaultValue []

let pinPriority (post: Post) =
    post.systemTags
    |> List.choose (fun tag ->
        if tag.StartsWith("pinned-", StringComparison.Ordinal) then
            match Int32.TryParse(tag.Substring(7), Globalization.NumberStyles.AllowLeadingSign, Globalization.CultureInfo.InvariantCulture) with
            | true, priority -> Some priority
            | _ -> None
        else None)
    |> List.sort
    |> List.tryHead

let isPinned (post: Post) =
    List.contains "pinned" post.systemTags || (pinPriority post |> Option.isSome)

let private loadFile directories n =
    let text = File.ReadAllText n

    if text.Contains("layout: post") then
        let file = Path.Combine(directories, (n |> Path.GetFileNameWithoutExtension) + ".md").Replace("\\", "/")
        let link =
            [|  "/"
                yield!
                    directories.Split(Path.DirectorySeparatorChar) |> Seq.skip 1
                Path.GetFileNameWithoutExtension(n) + ".html"
            |]
            |> Path.Combine
            |> fun s -> s.Replace("\\", "/")
        
        let config = FileContent.getConfig text

        let externalLink = config |> Map.tryFind "externallink"

        let summary, content = getContent text (externalLink |> Option.defaultValue link)

        let title = config |> Map.find "title" |> trimString
        // let author = config |> Map.tryFind "author" |> Option.map trimString
        let published = config |> Map.tryFind "published" |> Option.map (trimString >> System.DateTime.Parse)

        let tags =
            let tagsOpt =
                config
                |> Map.tryFind "tags"
                |> Option.map (trimString >> fun n -> n.Split ',' |> Array.toList)
            defaultArg tagsOpt []

        let thumbnail = config |> Map.tryFind "thumbnail"
        let description = config |> Map.tryFind "description" |> Option.map trimString
        

        { file = file
          link = link
          title = title
        //   author = author
          published = published
          tags = tags
          systemTags = parseSystemTags config
          status = config |> Map.tryFind "status" |> parseStatus
          content = content
          summary = summary
          thumbnail = thumbnail
          externalLink = externalLink
          description = description }
        |> Some
    else
        None


let loader (projectRoot: string) (siteContent: SiteContents) =
    let rec getFilesRecursively (path: string) directories = seq {
        for file in Directory.GetFiles path do
            if file.EndsWith ".md" then
                match loadFile directories file with
                | Some f -> yield f
                | _ -> ()

        for dir in Directory.GetDirectories path do
            
            let directories = Path.Combine(directories, Path.GetFileName(dir))
            yield! getFilesRecursively dir directories
    }

    let postsPath = Path.Combine(projectRoot, contentDir)

    getFilesRecursively postsPath contentDir
    |> Seq.iter siteContent.Add

    siteContent

