module ShaderRoutes

open System.IO
open Suave
open Suave.Filters
open Suave.Operators

// Suave's default MIME map does not include .frag/.glsl. Serve the known shader
// assets explicitly, without changing the handling of unrelated static files.
let create root =
    [ "profile-avatar.frag"; "background-common.glsl"; "background-water-velocity.frag"
      "background-water-height.frag"; "background-ink-advection.frag"
      "background-ink-overflow.frag"; "background-display.frag" ]
    |> List.map (fun name ->
        let file = Path.Combine(root, "_public", "js", "shaders", name)
        path ("/js/shaders/" + name)
        >=> Writers.setMimeType "text/plain; charset=utf-8"
        >=> (fun context -> async {
            if File.Exists file then
                return! Successful.OK (File.ReadAllText file) context
            else
                return! RequestErrors.NOT_FOUND "Shader not found" context
        }))
    |> choose
