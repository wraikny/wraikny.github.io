#r "../_lib/Fornax.Core.dll"
#load "layout.fsx"
#load "const.fsx"

open Markdig
open Html
open SinglePageTarget
open Singlepageloader

let generate' (ctx : SiteContents) (file: string) =
  ctx.TryGetValues<SinglePage>()
  |> Option.map (fun xs -> xs |> Seq.find (fun x -> x.file = file))
  |> function
  | None -> Layout.layout ctx "" []
  | Some sp ->
    let content = [
      Layout.pageBanner sp.title
      if not (System.String.IsNullOrWhiteSpace sp.content) then
        div [Class "container"] [
          section [Class "articles"] [
            div [Class <| sprintf "column is-%d is-offset-%d" Const.CardWidth Const.cardOffset] [
                div [Class "card article"] [
                    div [Class "card-content"] [
                        div [Class "content article-body"] [
                            !! sp.content
                        ]
                    ]
                ]
            ]
          ]
        ]]
    let pageClass = if sp.file = "contents/empty.md" then "empty-page" else ""
    Layout.layoutWithClass pageClass sp.showNavBar sp.noIndex ctx sp.title content

let generate (ctx : SiteContents) (projectRoot: string) (page: string) =
  generate' ctx page
  |> Layout.render ctx
