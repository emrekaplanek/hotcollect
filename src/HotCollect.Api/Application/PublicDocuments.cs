using HotCollect.Domain;
using System.Security.Claims;
using System.Text.Json;
using HotCollect.Infrastructure;

namespace HotCollect.Application;

public sealed record DocumentText(string Slug = "", string Title = "", string Description = "", string Body = "") { public bool Complete => Slug != "" && Title != "" && Description != "" && Body != ""; }
public sealed record DocumentInput(string Kind, Dictionary<string, DocumentText> Content, string[] Cars, bool Published, int Version);
public sealed record PublicDocument(Guid Id, string Kind, IReadOnlyDictionary<string, DocumentText> Content, string[] Cars, DateTime Updated);

/// <summary>Guides and hand-picked lists. A person writes and publishes them; nothing is published by itself.</summary>
public sealed class PublicDocuments(Database database)
{
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    (DateTime At, PublicDocument[] Items) cache;

    public async Task<PublicDocument[]> Published(CancellationToken ct)
    {
        if (cache.Items is not null && cache.At > DateTime.UtcNow.AddSeconds(-30)) return cache.Items;
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT id,kind,content,cars,updated_at FROM hotcollect.public_documents WHERE published ORDER BY updated_at,id", ct);
        var items = rows.Select(r => new PublicDocument((Guid)r["id"]!, (string)r["kind"]!, ((JsonElement)r["content"]!).Deserialize<Dictionary<string, DocumentText>>(Json)!, ((JsonElement)r["cars"]!).Deserialize<string[]>(Json)!, (DateTime)r["updated_at"]!)).ToArray();
        cache = (DateTime.UtcNow, items); return items;
    }
    public async Task<object> All(CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        return await Database.Query(db, "SELECT id,kind,content,cars,published,version,updated_at FROM hotcollect.public_documents ORDER BY kind DESC,content->'tr'->>'title',id", ct);
    }
    public async Task Save(ClaimsPrincipal actor, Guid id, DocumentInput input, CatalogSnapshot catalog, CancellationToken ct)
    {
        AccessService.Require(actor, "SettingsManage");
        static void Check(bool ok, string message) { if (!ok) throw new AppError(400, message); }
        Check(input is { Kind: "guide" or "collection", Content: not null, Cars: { Length: <= 300 } } && id != Guid.Empty, "Belgeyi kontrol et.");
        var content = PublicTexts.Languages.ToDictionary(l => l, l => input.Content!.GetValueOrDefault(l) ?? new());
        Check(content.Values.All(t => t is { Slug.Length: <= 90, Title.Length: <= 160, Description.Length: <= 300, Body.Length: <= 30_000 } && Slugs.Of(t.Slug) == t.Slug), "Adres adı küçük harf, rakam ve tireden oluşmalı; metinler çok uzun olmamalı.");
        var missing = input.Cars.Where(c => !catalog.Cars.ContainsKey(c)).Take(3).ToArray(); Check(missing.Length == 0, "Katalogda bulunmayan araç: " + string.Join(", ", missing));
        Check(!input.Published || content.Values.Any(t => t.Complete), "Yayınlamak için en az bir dilde adres, başlık, açıklama ve metin tamamlanmalı.");
        Check(!input.Published || input.Kind != "collection" || input.Cars.Length > 0, "Yayınlamak için listeye en az bir araç ekle.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var args = new (string, object?)[] { ("id", id), ("k", input.Kind), ("c", JsonSerializer.Serialize(content, Json)), ("cars", JsonSerializer.Serialize(input.Cars.Distinct(), Json)), ("p", input.Published), ("v", input.Version) };
        try
        {
            var n = input.Version == 0 ? await Database.Execute(db, "INSERT INTO hotcollect.public_documents(id,kind,content,cars,published) VALUES(@id,@k,@c::jsonb,@cars::jsonb,@p) ON CONFLICT(id) DO NOTHING", ct, args)
                : await Database.Execute(db, "UPDATE hotcollect.public_documents SET content=@c::jsonb,cars=@cars::jsonb,published=@p,version=version+1,updated_at=now() WHERE id=@id AND kind=@k AND version=@v", ct, args);
            if (n == 0) throw new AppError(409, "Belge başka bir yerde değişti; yenile.");
        }
        catch (Npgsql.PostgresException e) when (e.SqlState == "23505") { throw new AppError(409, "Bu adres adı başka bir belgede kullanılıyor."); }
        await AccessService.Audit(db, AccessService.User(actor), AccessService.User(actor), "seo.document", input.Published ? "Yayında" : "Taslak", new { }, new { id, input.Kind, input.Published }, ct);
        await tx.CommitAsync(ct); cache = default;
    }
}
