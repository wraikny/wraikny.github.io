#load "listpage.fsx"

let generate (ctx : SiteContents) (projectRoot: string) (page: string) =
  Listpage.generate' "Libraries" Const.Tag.library ctx page
  |> Layout.render ctx
