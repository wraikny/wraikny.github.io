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
    section [Class "hero is-info is-small is-bold"] [
      div [Class "hero-body"] [
        div [Class "container has-image-centered"] [
          h1 [Class "title"] [!!desc]
        ]
      ]
    ]
    if current = 1 then
      let profile =
        ctx.TryGetValues<Aboutloader.Section>()
        |> Option.defaultValue Seq.empty
        |> Seq.tryFind (fun section -> section.Id = "profile")
      match profile with
      | Some profile ->
        div [ Class "container home-profile" ] [
          div [ Class "column is-10 is-offset-1" ] [ Layout.profileCard profile ]
        ]
      | None -> ()
    Layout.postcardsLayout posts
    div [ Class "container" ] [
      div [ Class "column is-10 is-offset-1" ] [ Layout.pagination current total ]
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
