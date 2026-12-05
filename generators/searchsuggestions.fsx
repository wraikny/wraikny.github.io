#r "../_lib/Fornax.Core.dll"
#if !FORNAX
#load "../loaders/postloader.fsx"
#endif

open System.Text.Json

let generate (ctx: SiteContents) (_: string) (_: string) =
    ctx.TryGetValues<Postloader.Post>()
    |> Option.defaultValue Seq.empty
    |> Seq.map (fun post -> {| tags = post.tags; status = post.status |> Option.map (Postloader.statusInfo >> fst) |> Option.defaultValue "none"; published = post.published |> Option.map (fun date -> date.ToString("yyyy-MM-dd")) |> Option.defaultValue "" |})
    |> Seq.toArray
    |> JsonSerializer.Serialize
