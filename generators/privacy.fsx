#load "singlepage.fsx"

let generate (ctx: SiteContents) (projectRoot: string) (_: string) =
    Singlepage.generate ctx projectRoot "contents/privacy-policy.md"
