open System

let isProjectLink (link: string) =
    [ "games"; "works"; "libraries" ]
    |> List.exists (fun category -> link.StartsWith("/" + category + "/", StringComparison.Ordinal))

let outputPath link =
    if not (isProjectLink link) then invalidArg "link" "Only project pages have embedded cards."
    "embeds" + link

let url link = "/" + outputPath link
