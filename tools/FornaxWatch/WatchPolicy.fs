module WatchPolicy

open System
open System.IO

let private excludedDirectories =
    set [ ".git"; "_public"; ".sass-cache"; ".ionide"; "bin"; "obj" ]

let shouldHandle (projectRoot: string) (fullPath: string) =
    let relativePath = Path.GetRelativePath(projectRoot, fullPath)
    let fragments = relativePath.Split([| '/'; '\\' |], StringSplitOptions.RemoveEmptyEntries)
    not (Path.IsPathRooted relativePath)
    && fragments.Length > 0
    && fragments.[0] <> ".."
    && not (fragments |> Array.exists (fun fragment -> excludedDirectories.Contains(fragment.ToLowerInvariant())))
