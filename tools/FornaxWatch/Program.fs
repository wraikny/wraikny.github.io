module FornaxWatch

open System
open System.Collections.Concurrent
open System.IO
open System.Threading
open Suave
open Suave.Filters
open Suave.Operators

let private generate root =
    try
        Generator.GeneratorEvaluator.removeItemFromGeneratorCache()
        Generator.generateFolder (SiteContents()) root true
        true
    with error ->
        eprintfn "%O" error
        eprintfn "Generation failed. Waiting for changes..."
        false

[<EntryPoint>]
let main args =
    let port =
        match args with
        | [||] -> Some 8080us
        | [| "--port"; value |] ->
            match UInt16.TryParse value with
            | true, port when port > 0us -> Some port
            | _ -> None
        | _ -> None

    match port with
    | None ->
        eprintfn "Run dotnet fsi build.fsx --target Watch from the site root."
        1
    | Some port ->
        let root = Directory.GetCurrentDirectory()
        if not (File.Exists(Path.Combine(root, "config.fsx"))) then
            eprintfn "Run this command from the site root containing config.fsx."
            1
        else
            use cancellation = new CancellationTokenSource()
            use changes = new BlockingCollection<string>()
            use watcher = new FileSystemWatcher(root)
            watcher.IncludeSubdirectories <- true
            watcher.NotifyFilter <- NotifyFilters.DirectoryName ||| NotifyFilters.LastWrite ||| NotifyFilters.FileName

            let enqueue path =
                if WatchPolicy.shouldHandle root path then
                    changes.Add path

            watcher.Created.Add(fun e -> enqueue e.FullPath)
            watcher.Changed.Add(fun e ->
                // Directory timestamps can change as a side effect of generated files.
                if not (Directory.Exists e.FullPath) then enqueue e.FullPath)
            watcher.Deleted.Add(fun e -> enqueue e.FullPath)
            watcher.Renamed.Add(fun e ->
                if WatchPolicy.shouldHandle root e.OldFullPath || WatchPolicy.shouldHandle root e.FullPath then
                    changes.Add e.FullPath)
            watcher.Error.Add(fun e ->
                eprintfn "Watcher error; scheduling a full rebuild: %O" (e.GetException())
                changes.Add root)

            let cancelHandler = ConsoleCancelEventHandler(fun _ e ->
                e.Cancel <- true
                cancellation.Cancel())
            Console.CancelKeyPress.AddHandler cancelHandler

            try
                // Observe edits during generation, but never generated output or Git metadata.
                watcher.EnableRaisingEvents <- true
                generate root |> ignore
                let serverConfig =
                    { Fornax.getWebServerConfig (Some port) with
                        cancellationToken = cancellation.Token }
                let directoryRoutes =
                    [ "about"; "articles"; "games"; "works"; "libraries"; "privacy-policy"; "search" ]
                    |> List.map (fun page ->
                        choose [ path ("/" + page); path ("/" + page + "/") ]
                        >=> Files.file (Path.Combine(root, "_public", page, "index.html")))
                let homeRoute = path "/" >=> Files.file (Path.Combine(root, "_public", "index.html"))
                let archivePage page =
                    let file = Path.Combine(root, "_public", "page", string page, "index.html")
                    if page < 2 || not (File.Exists file) then RequestErrors.NOT_FOUND "Page not found"
                    else Files.file file
                let archiveRoutes = choose [ pathScan "/page/%i/" archivePage; pathScan "/page/%i" archivePage ]
                let profileAvatarShaderRoute =
                    let shaderPath = Path.Combine(root, "_public", "js", "shaders", "profile-avatar.frag")
                    path "/js/shaders/profile-avatar.frag"
                    >=> Writers.setMimeType "text/plain; charset=utf-8"
                    >=> (fun context -> async {
                        if File.Exists shaderPath then
                            return! Successful.OK (File.ReadAllText shaderPath) context
                        else
                            return! RequestErrors.NOT_FOUND "Shader not found" context
                    })
                let router =
                    choose ([ homeRoute; archiveRoutes; profileAvatarShaderRoute ] @ directoryRoutes @ [ Fornax.router root ])
                let _, server = startWebServerAsync serverConfig router
                Async.Start(server, cancellation.Token)
                printfn "Watch mode started at http://localhost:%d/. Press Ctrl+C to exit." port

                try
                    while not cancellation.IsCancellationRequested do
                        let first = changes.Take(cancellation.Token)
                        let mutable next = ""
                        // Coalesce editor save bursts; changes during generation remain queued.
                        while changes.TryTake(&next, 250, cancellation.Token) do ()
                        printfn "Changes detected: %s" first
                        if generate root then
                            Fornax.signalContentChanged.Trigger(Choice1Of2 ())
                with :? OperationCanceledException -> ()
                0
            finally
                watcher.EnableRaisingEvents <- false
                cancellation.Cancel()
                Console.CancelKeyPress.RemoveHandler cancelHandler
