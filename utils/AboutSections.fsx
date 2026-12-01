type Target = { Id: string; Title: string; Filename: string }

/// IDs preserve existing incoming anchors; this list defines the display order.
let targets = [
    { Id = "profile"; Title = "Profile"; Filename = "contents/about/profile.md" }
    { Id = "skills"; Title = "Skills"; Filename = "contents/about/skills.md" }
    { Id = "brief-history"; Title = "Brief History"; Filename = "contents/about/brief-history.md" }
    { Id = "favorites"; Title = "Favorites"; Filename = "contents/about/favorites.md" }
    { Id = "link"; Title = "Link"; Filename = "contents/about/links.md" }
]
