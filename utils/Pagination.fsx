let pageSize = 10

let pages size (items: 'a list) =
    if size < 1 then invalidArg "size" "Page size must be positive."
    match List.chunkBySize size items with
    | [] -> [ [] ]
    | chunks -> chunks

let url page =
    if page < 1 then invalidArg "page" "Page number must be positive."
    if page = 1 then "/" else sprintf "/page/%d/" page

let outputPath page =
    if page = 1 then "index.html" else (url page).TrimStart('/') + "index.html"
