type DisplayStyle =
    | Vertical
    | Tiles of columns: int

type ThumbnailStyle =
    | Original
    | AspectRatio of width: int * height: int

type ThumbnailFit =
    | Fit
    | Trim

type Config = {
    Style: DisplayStyle
    Thumbnail: ThumbnailStyle
    ThumbnailFit: ThumbnailFit
}

let defaultConfig = {
    Style = Vertical
    Thumbnail = Original
    ThumbnailFit = Fit
}

let validate config =
    match config.Style with
    | Tiles columns when columns < 1 -> invalidArg "config" "Tile columns must be positive."
    | _ -> ()

    match config.Thumbnail with
    | AspectRatio (width, height) when width < 1 || height < 1 ->
        invalidArg "config" "Thumbnail ratio dimensions must be positive."
    | _ -> ()
