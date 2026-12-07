#r "../../tools/FornaxWatch/bin/Debug/net8.0/Suave.dll"
#load "../../tools/FornaxWatch/ShaderRoutes.fs"

open System
open System.IO
open System.Net
open System.Net.Http
open System.Net.Sockets
open System.Threading
open Suave

let sourceRoot = Path.GetFullPath(Path.Combine(__SOURCE_DIRECTORY__, "../.."))
let root = Path.Combine(Path.GetTempPath(), "fornax-shader-routes-" + Guid.NewGuid().ToString("N"))
let shaderDirectory = Path.Combine(root, "_public", "js", "shaders")
Directory.CreateDirectory shaderDirectory |> ignore
let names =
    [ "profile-avatar.frag"; "background-common.glsl"; "background-water-velocity.frag"
      "background-water-height.frag"; "background-ink-advection.frag"
      "background-ink-overflow.frag"; "background-display.frag" ]
for name in names do
    File.Copy(Path.Combine(sourceRoot, "js", "shaders", name), Path.Combine(shaderDirectory, name))
let listener = new TcpListener(IPAddress.Loopback, 0)
listener.Start()
let port = (listener.LocalEndpoint :?> IPEndPoint).Port
listener.Stop()
let cancellation = new CancellationTokenSource()
let config =
    { defaultConfig with
        bindings = [ HttpBinding.createSimple HTTP "127.0.0.1" port ]
        cancellationToken = cancellation.Token }
let listening, server = startWebServerAsync config (ShaderRoutes.create root)
Async.Start(server, cancellation.Token)
Async.RunSynchronously(listening, 10000) |> ignore
let client = new HttpClient(Timeout = TimeSpan.FromSeconds 10.0)

try
    for name in names do
        use response = client.GetAsync(sprintf "http://127.0.0.1:%d/js/shaders/%s" port name).Result
        if response.StatusCode <> HttpStatusCode.OK then failwithf "Shader HTTP request failed: %s" name
        if response.Content.Headers.ContentType.MediaType <> "text/plain" then failwithf "Incorrect shader MIME type: %s" name
        let expected = File.ReadAllText(Path.Combine(sourceRoot, "js", "shaders", name))
        if response.Content.ReadAsStringAsync().Result <> expected then failwithf "Shader content differs: %s" name
        printfn "PASS: GET /js/shaders/%s returns the exact shader with text/plain" name
    File.Delete(Path.Combine(shaderDirectory, "background-water-velocity.frag"))
    use missing = client.GetAsync(sprintf "http://127.0.0.1:%d/js/shaders/background-water-velocity.frag" port).Result
    if missing.StatusCode <> HttpStatusCode.NotFound then failwith "Missing shader must return HTTP 404"
    printfn "PASS: Missing shader returns HTTP 404"
finally
    cancellation.Cancel()
    client.Dispose()
    cancellation.Dispose()
    if not (Path.GetFullPath(root).StartsWith(Path.GetFullPath(Path.GetTempPath()), StringComparison.OrdinalIgnoreCase)) then
        failwith "Test fixture is outside the temporary directory"
    Directory.Delete(root, true)
