open System.Text.RegularExpressions

// Strip only anchor tags from rendered HTML, keeping their children and other
// markup. Quoted attribute values may contain '>', so do not stop at those.
let private anchors =
    Regex("""</?a(?=\s|/?>)(?:[^>"']|"[^"]*"|'[^']*')*>""", RegexOptions.IgnoreCase)

let withoutLinks html = anchors.Replace(html, "")
