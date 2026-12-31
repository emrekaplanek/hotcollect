namespace HotCollect.Application;

public sealed record SeoText { public string Title { get; init; } = ""; public string Description { get; init; } = ""; }
/// <summary>An administrator's own words for one page, by its address without the domain (for example <c>/tr/years/2026</c>).</summary>
public sealed record SeoOverride { public string Path { get; init; } = ""; public string Title { get; init; } = ""; public string Description { get; init; } = ""; public bool Closed { get; init; } }
/// <summary>Two spellings of one car, brand or series that an administrator has confirmed to be the same. <c>From</c> and <c>To</c> are address names.</summary>
public sealed record SeoAlias { public string Kind { get; init; } = "car"; public string From { get; init; } = ""; public string To { get; init; } = ""; }
public sealed record SeoSettings
{
    /// <summary>The pages that can be read without signing in. Off: they answer 404.</summary>
    public bool Pages { get; init; } = true;
    /// <summary>Search engines may list the site. Works only on the permanent address in production.</summary>
    public bool Indexing { get; init; }
    /// <summary>The right to publish the catalogue data has been settled. Until then no page built from it is offered to search engines.</summary>
    public bool Vehicles { get; init; }
    /// <summary>Photos that members gave for the catalogue may appear on public pages. Photos of the data source never do.</summary>
    public bool MemberPhotos { get; init; }
    /// <summary>Other sites may embed the small vehicle and collection cards.</summary>
    public bool Widgets { get; init; } = true;
    public string Verification { get; init; } = "";
    /// <summary>Own title and description per page kind and language, for example <c>year.tr</c>. Empty: the built-in text.</summary>
    public Dictionary<string, SeoText> Templates { get; init; } = [];
    public SeoOverride[] Overrides { get; init; } = [];
    public SeoAlias[] Aliases { get; init; } = [];
}

/// <summary>The only place that decides whether search engines may list a page. Every missing condition means no.</summary>
public static class SeoPolicy
{
    public static List<string> Closed(SeoSettings seo, SiteSettings site, string stage, string? host)
    {
        var name = Deployment.Host(host); var why = new List<string>();
        if (stage != Deployment.ProductionStage) why.Add("Ortam canlı değil: " + AdPolicy.StageName(stage) + ".");
        if (site.Domain == "") why.Add("Kalıcı alan adı Marka ve hukuki bilgiler ekranında yazılmadı.");
        else if (name != site.Domain) why.Add("Bu adres kalıcı alan adı değil.");
        if (Deployment.TemporaryHosts.Contains(name)) why.Add("Bu adres geçici; hiçbir ayarla açılamaz.");
        if (!seo.Indexing) why.Add("\"Google'da listelensin\" ayarı kapalı.");
        return why;
    }
    public static bool Open(SeoSettings seo, SiteSettings site, string stage, string? host) => Closed(seo, site, stage, host).Count == 0;

    /// <summary>Canonical addresses use the permanent domain once it is known, never the address the request happened to name.</summary>
    public static string Origin(SiteSettings site, HttpRequest request) => site.Domain != "" ? "https://" + site.Domain : $"{request.Scheme}://{request.Host}";
}
