#load "taglist.fsx"

let generate (ctx : SiteContents) (projectRoot: string) (page: string) =
  Taglist.generate' "Games" Const.Tag.game ctx page
  |> Layout.render ctx
