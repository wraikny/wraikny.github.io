type CardShape =
    | Square
    | Portrait

type AdaptiveGrid = {
    MaxColumns: int
    Shape: CardShape
}

let defaultAdaptiveGrid = { MaxColumns = 3; Shape = Square }

let validateGrid config =
    if config.MaxColumns < 1 || config.MaxColumns > 3 then
        invalidArg "config" "Adaptive grid columns must be between 1 and 3."

type DisplayStyle =
    | Vertical
    | Tiles of columns: int
    | AdaptiveTiles of AdaptiveGrid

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
    | AdaptiveTiles grid -> validateGrid grid
    | _ -> ()

    match config.Thumbnail with
    | AspectRatio (width, height) when width < 1 || height < 1 ->
        invalidArg "config" "Thumbnail ratio dimensions must be positive."
    | _ -> ()
