#load "listpage.fsx"

let config = {
  Listpage.defaultConfig with
    Style = Listconfig.AdaptiveTiles { Listconfig.defaultAdaptiveGrid with Shape = Listconfig.Portrait }
    Thumbnail = Listconfig.AspectRatio (16, 9)
    ThumbnailFit = Listconfig.Trim
}

let generate (ctx : SiteContents) (projectRoot: string) (page: string) =
  Listpage.generateWith config "Articles" Const.Tag.article ctx page
  |> Layout.render ctx
