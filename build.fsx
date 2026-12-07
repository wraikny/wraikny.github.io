#!dotnet fsi

#r "nuget: Fake.Core.Target, 6.2.0"
#r "nuget: Fake.DotNet.Cli, 6.2.0"
#r "nuget: Fake.IO.FileSystem, 6.2.0"

open System
open System.IO
open Fake.Core
open Fake.Core.TargetOperators
open Fake.DotNet
open Fake.IO

fsi.CommandLineArgs
|> Array.skip 1
|> Array.toList
|> Context.FakeExecutionContext.Create false __SOURCE_FILE__
|> Context.RuntimeContext.Fake
|> Context.setExecutionContext

Target.initEnvironment ()

let root = __SOURCE_DIRECTORY__
let watchProject = Path.Combine(root, "tools/FornaxWatch/FornaxWatch.fsproj")
let watchTests = Path.Combine(root, "tests/FornaxWatch/WatchPolicyTests.fsx")
let shaderRouteTests = Path.Combine(root, "tests/FornaxWatch/ShaderRoutesTests.fsx")
let routeTests = Path.Combine(root, "tests/SiteGeneration/RoutesTests.fsx")
let indexingTests = Path.Combine(root, "tests/SiteGeneration/IndexingTests.fsx")
let listTests = Path.Combine(root, "tests/SiteGeneration/ListLayoutTests.fsx")
let homeAboutTests = Path.Combine(root, "tests/SiteGeneration/HomeAboutTests.fsx")
let embedTests = Path.Combine(root, "tests/SiteGeneration/EmbedTests.fsx")
let searchTests = Path.Combine(root, "tests/SiteGeneration/SearchTests.fsx")
let javascriptTests = Path.Combine(root, "tests/JavaScript/All.test.cjs")

// Invoke the CLI directly, without depending on FAKE's MSBuild binary-log reader.
let runDotnet command arguments =
    let result =
        DotNet.exec
            (fun options -> { options with WorkingDirectory = root })
            command
            (arguments |> Arguments.ofList |> Arguments.toWindowsCommandLine)

    if not result.OK then
        failwithf "dotnet %s failed (exit %d)." command result.ExitCode

Target.description "Restore the pinned local tools."
Target.create "Restore.Tools" (fun _ -> runDotnet "tool" [ "restore" ])

Target.description "Restore local tools and the development watcher project."
Target.create "Restore" (fun _ -> runDotnet "restore" [ watchProject ])

Target.description "Generate the production site in _public (default target)."
Target.create "Build" (fun _ -> runDotnet "fornax" [ "build" ])

Target.description "Build the development watcher."
Target.create "Watch.Build" (fun _ ->
    runDotnet "build" [ watchProject; "--no-restore" ])

Target.description "Serve the site with Git metadata excluded from live reload."
Target.create "Watch" (fun _ ->
    runDotnet "run" [ "--project"; watchProject; "--no-build"; "--no-restore" ])

Target.description "Compile the watcher and test its file monitoring policy."
Target.create "Test" (fun _ ->
    runDotnet "fsi" [ "--exec"; watchTests ]
    runDotnet "fsi" [ "--exec"; shaderRouteTests ])

Target.description "Verify generated page routes and compatibility outputs."
Target.create "Test.Routes" (fun _ -> runDotnet "fsi" [ "--exec"; routeTests ])

Target.description "Verify public and search-excluded page indexing settings."
Target.create "Test.Indexing" (fun _ -> runDotnet "fsi" [ "--exec"; indexingTests ])

Target.description "Verify configurable list rendering and validation."
Target.create "Test.Lists" (fun _ -> runDotnet "fsi" [ "--exec"; listTests ])

Target.description "Verify static Home pagination and About content preservation."
Target.create "Test.HomeAbout" (fun _ -> runDotnet "fsi" [ "--exec"; homeAboutTests ])

Target.description "Verify embedded project cards and description rendering."
Target.create "Test.Embeds" (fun _ -> runDotnet "fsi" [ "--exec"; embedTests ])

Target.description "Verify standalone search metadata and existing page isolation."
Target.create "Test.Search" (fun _ -> runDotnet "fsi" [ "--exec"; searchTests ])

Target.description "Verify browser JavaScript behavior with Node.js."
Target.create "Test.JavaScript" (fun _ ->
    let result =
        CreateProcess.fromRawCommand "node" [ javascriptTests ]
        |> CreateProcess.withWorkingDirectory root
        |> Proc.run
    if result.ExitCode <> 0 then
        failwithf "JavaScript tests failed (exit %d)." result.ExitCode)

Target.description "Build the production site and run all regression tests."
Target.create "Check" ignore

Target.description "Remove generated site, Sass cache, and watcher build outputs."
Target.create "Clean" (fun _ ->
    let directories =
        [ "_public"; ".sass-cache"; "tools/FornaxWatch/bin"; "tools/FornaxWatch/obj" ]
        |> List.map (fun relative -> Path.GetFullPath(Path.Combine(root, relative)))

    let prefix = Path.GetFullPath(root) + string Path.DirectorySeparatorChar
    for directory in directories do
        if not (directory.StartsWith(prefix, StringComparison.Ordinal)) then
            failwithf "Refusing to clean a directory outside the project: %s" directory

    Shell.deleteDirs directories)

"Restore.Tools" ==> "Restore" |> ignore
"Restore" ==> "Build" |> ignore
"Restore" ==> "Watch.Build" ==> "Watch" |> ignore
"Watch.Build" ==> "Test" |> ignore
"Build" ==> "Test.Routes" |> ignore
"Build" ==> "Test.Indexing" ==> "Check" |> ignore
"Build" ==> "Check" |> ignore
"Test" ==> "Check" |> ignore
"Test.Routes" ==> "Check" |> ignore
"Test.JavaScript" ==> "Check" |> ignore
"Restore.Tools" ==> "Test.Lists" ==> "Check" |> ignore
"Build" ==> "Test.HomeAbout" ==> "Check" |> ignore
"Build" ==> "Test.Embeds" ==> "Check" |> ignore
"Build" ==> "Test.Search" ==> "Check" |> ignore

Target.runOrDefaultWithArguments "Build"
