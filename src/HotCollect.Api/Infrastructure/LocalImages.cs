using Microsoft.Data.Sqlite;
using System.Security.Cryptography;
using System.Text.RegularExpressions;

namespace HotCollect.Infrastructure;

// Only read the mounted files. Never open the Windows writer's WAL/SHM with Linux SQLite.
public sealed class LocalImages(IConfiguration config, ILogger<LocalImages> log) : BackgroundService
{
    volatile Dictionary<Guid, List<string>> ready = new();
    public IReadOnlyList<string> Gallery(Guid id) => ready.GetValueOrDefault(id) ?? [];
    public Guid[] AvailableIds => ready.Keys.ToArray();
    public string? Find(Guid id) => Gallery(id).FirstOrDefault();

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        if (config["LocalImages:Directory"] is not { Length: > 0 } root) return;
        var source = Path.Combine(root, "photos.sqlite");
        var status = Path.Combine(root, "public", "status.json");
        (long, long, long, long)? previous = null;
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30));
        do
        {
            try
            {
                var wal = new FileInfo(source + "-wal");
                var stamp = (File.GetLastWriteTimeUtc(source).Ticks, wal.LastWriteTimeUtc.Ticks,
                    wal.Exists ? wal.Length : 0L, File.GetLastWriteTimeUtc(status).Ticks);
                if (stamp == previous) continue;
                var next = await Snapshot(source, ct);
                ready = next;
                previous = stamp;
                log.LogInformation("Local image index ready: {Count} variants", next.Count);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or SqliteException or InvalidDataException)
            {
                log.LogWarning("Local image index unavailable ({Type}), retaining previous snapshot", e.GetType().Name);
            }
        } while (await timer.WaitForNextTickAsync(ct));
    }

    static async Task Copy(string from, string to, CancellationToken ct)
    {
        await using var input = new FileStream(from, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 65536, true);
        await using var output = new FileStream(to, FileMode.CreateNew, FileAccess.Write, FileShare.None, 65536, true);
        await input.CopyToAsync(output, ct);
    }

    public static async Task<Dictionary<Guid, List<string>>> Snapshot(string source, CancellationToken ct)
    {
        var folder = Directory.CreateTempSubdirectory("hc-images-");
        try
        {
            var file = Path.Combine(folder.FullName, "index.sqlite");
            await Copy(source, file, ct);
            if (File.Exists(source + "-wal")) await Copy(source + "-wal", file + "-wal", ct);
            using var db = new SqliteConnection(new SqliteConnectionStringBuilder {
                DataSource = file, Mode = SqliteOpenMode.ReadWrite, Pooling = false
            }.ToString());
            db.Open();
            using var query = db.CreateCommand();
            query.CommandText = "PRAGMA trusted_schema=OFF; PRAGMA quick_check;";
            if (query.ExecuteScalar() as string != "ok") throw new InvalidDataException();
            query.CommandText = """
                SELECT l.variant_id, p.path FROM links l JOIN photos p ON l.url = p.url
                WHERE l.position > 0 AND p.path IS NOT NULL AND p.error IS NULL
                ORDER BY l.variant_id, l.position
                """;
            using var reader = query.ExecuteReader();
            var result = new Dictionary<Guid, List<string>>();
            while (reader.Read())
            {
                ct.ThrowIfCancellationRequested();
                var path = reader.GetString(1);
                if (Guid.TryParseExact(reader.GetString(0), "D", out var id) &&
                    Regex.IsMatch(path, @"\A/[a-f0-9]{64}\.webp\z", RegexOptions.CultureInvariant))
                {
                    if (!result.TryGetValue(id, out var images)) result[id] = images = [];
                    var hash = path[1..65];
                    if (!images.Contains(hash)) images.Add(hash);
                }
            }
            return result;
        }
        finally { folder.Delete(true); }
    }

    public static async Task<byte[]?> Fetch(HttpClient client, string hash, CancellationToken ct)
    {
        try
        {
            using var response = await client.GetAsync(hash + ".webp", ct);
            if (!response.IsSuccessStatusCode || response.Content.Headers.ContentType?.MediaType != "image/webp") return null;
            var bytes = await response.Content.ReadAsByteArrayAsync(ct);
            return Convert.ToHexStringLower(SHA256.HashData(bytes)) == hash ? bytes : null;
        }
        catch (HttpRequestException) { return null; }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return null; }
    }
}
