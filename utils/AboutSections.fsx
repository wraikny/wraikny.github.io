open System.Net
open System.Text.RegularExpressions

type Section = { Id: string; Title: string; Content: string }

/// Split only the h2 headings produced by the Markdown loader; retain body HTML verbatim.
let split (html: string) =
    let headings = Regex.Matches(html, "<h2\\b(?<attrs>[^>]*)>(?<title>.*?)</h2>", RegexOptions.Singleline)
    let preamble = if headings.Count = 0 then html else html.Substring(0, headings[0].Index)
    let sections = [
        for i in 0 .. headings.Count - 1 do
            let heading = headings[i]
            let start = heading.Index + heading.Length
            let finish = if i + 1 < headings.Count then headings[i + 1].Index else html.Length
            let id = Regex.Match(heading.Groups["attrs"].Value, "\\bid=\"([^\"]+)\"")
            yield {
                Id = if id.Success then id.Groups[1].Value else sprintf "about-section-%d" (i + 1)
                Title = Regex.Replace(heading.Groups["title"].Value, "<[^>]+>", "") |> WebUtility.HtmlDecode
                Content = html.Substring(start, finish - start)
            }
    ]
    preamble, sections
