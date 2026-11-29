#load "taglist.fsx"

let generate (ctx : SiteContents) (projectRoot: string) (page: string) =
  Taglist.generate' "Articles" Const.Tag.article ctx page
  |> Layout.render ctx
