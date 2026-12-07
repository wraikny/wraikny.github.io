#r "../_lib/Fornax.Core.dll"

type Page = {
    title: string
    link: string
}

let loader (projectRoot: string) (siteContent: SiteContents) =
    siteContent.Add({title = "Home"; link = "/"})
    siteContent.Add({title = "About"; link = "/about"})
    siteContent.Add({title = "Articles"; link = "/articles"})
    siteContent.Add({title = "Games"; link = "/games"})
    siteContent.Add({title = "Works"; link = "/works"})
    siteContent.Add({title = "Libraries"; link = "/libraries"})
    siteContent.Add({title = "Empty"; link = "/empty/"})

    siteContent
