#r "../_lib/Fornax.Core.dll"
#load "layout.fsx"

open Html

let generatePage (ctx : SiteContents) current total posts =
  let siteInfo = ctx.TryGetValue<Globalloader.SiteInfo> ()
  let desc =
    siteInfo
    |> Option.map (fun si -> si.description)
    |> Option.defaultValue ""

  Layout.layout ctx "Home" [
    Layout.pageBanner desc
    if current = 1 then
      let profile =
        ctx.TryGetValues<Aboutloader.Section>()
        |> Option.defaultValue Seq.empty
        |> Seq.tryFind (fun section -> section.Id = "profile")
      match profile with
      | Some profile ->
        div [ Class "container home-profile" ] [
          div [ Class "site-content-width" ] [ Layout.profileCard profile ]
        ]
      | None -> ()
      let pinned =
        ctx.TryGetValues<Postloader.Post>()
        |> Option.defaultValue Seq.empty
        |> Seq.filter (fun post -> post.systemTags |> List.contains "pinned")
        |> Seq.toList
      if not pinned.IsEmpty then Layout.pinnedPostcardsLayout pinned
    Layout.postcardsLayout posts
    div [ Class "container" ] [
      div [ Class "site-content-width" ] [ Layout.pagination current total ]
    ]
  ]

let generate (ctx : SiteContents) (projectRoot: string) (page: string) =
  let pages =
    ctx.TryGetValues<Postloader.Post> ()
    |> Option.defaultValue Seq.empty
    |> Seq.sortByDescending Layout.published
    |> Seq.toList
    |> Pagination.pages Pagination.pageSize
  pages
  |> List.mapi (fun index posts ->
      let current = index + 1
      Pagination.outputPath current, (generatePage ctx current pages.Length posts |> Layout.render ctx))
