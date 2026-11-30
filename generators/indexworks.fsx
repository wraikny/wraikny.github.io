#load "listpage.fsx"

let config = {
  Listpage.defaultConfig with
    Style = Listconfig.Tiles 3
    Thumbnail = Listconfig.AspectRatio (16, 9)
    ThumbnailFit = Listconfig.Trim
}

let generate (ctx : SiteContents) (projectRoot: string) (page: string) =
  Listpage.generateWith config "Works" Const.Tag.work ctx page
  |> Layout.render ctx
