#load "listpage.fsx"

let generate (ctx : SiteContents) (projectRoot: string) (page: string) =
  Listpage.generate' "Articles" Const.Tag.article ctx page
  |> Layout.render ctx
