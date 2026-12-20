using System.Text.Json;
using Npgsql;
using NpgsqlTypes;
namespace HotCollect.Infrastructure;

public sealed class Database : IAsyncDisposable
{
    readonly NpgsqlDataSource source;
    public Database(IConfiguration config) { source = NpgsqlDataSource.Create(config.GetConnectionString("Catalog") ?? throw new InvalidOperationException("ConnectionStrings__Catalog gerekli.")); }
    public Task<NpgsqlConnection> Open(CancellationToken ct) => source.OpenConnectionAsync(ct).AsTask();
    public static NpgsqlCommand Command(NpgsqlConnection db, string sql, params (string, object?)[] args)
    {
        var cmd = new NpgsqlCommand(sql, db);
        foreach (var (key, value) in args) cmd.Parameters.Add(new NpgsqlParameter(key, value ?? DBNull.Value));
        return cmd;
    }
    public static async Task<List<Dictionary<string, object?>>> Query(NpgsqlConnection db, string sql, CancellationToken ct, params (string, object?)[] args)
    {
        await using var cmd = Command(db, sql, args);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        var rows = new List<Dictionary<string, object?>>();
        while (await reader.ReadAsync(ct))
        {
            var row = new Dictionary<string, object?>();
            for (var i = 0; i < reader.FieldCount; i++) row[reader.GetName(i)] = reader.IsDBNull(i) ? null : reader.GetDataTypeName(i) is "jsonb" or "json" ? JsonSerializer.Deserialize<JsonElement>(reader.GetString(i)) : reader.GetValue(i);
            rows.Add(row);
        }
        return rows;
    }
    public static async Task<int> Execute(NpgsqlConnection db, string sql, CancellationToken ct, params (string, object?)[] args)
    { await using var cmd = Command(db, sql, args); return await cmd.ExecuteNonQueryAsync(ct); }
    public async Task Migrate(CancellationToken ct)
    {
        await using var db = await Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        await Execute(db, "SELECT pg_advisory_xact_lock(72915483)", ct);
        var schema=await Query(db,"SELECT to_regclass('hotcollect.schema_versions') IS NOT NULL AS ready",ct);
        var applied=schema[0]["ready"] is true?(await Query(db,"SELECT version FROM hotcollect.schema_versions",ct)).Select(x=>(int)x["version"]!).ToHashSet():new HashSet<int>();
        // Migration is embedded so publishing and containers use the same reviewed SQL.
        foreach (var name in typeof(Database).Assembly.GetManifestResourceNames().Where(n => n.StartsWith("HotCollect.Migrations.")).OrderBy(n => n, StringComparer.Ordinal))
        {
            var version=int.Parse(name.Split('.')[^2]);
            if(applied.Contains(version))continue;
            using var stream = typeof(Database).Assembly.GetManifestResourceStream(name)!;
            using var reader = new StreamReader(stream);
            await Execute(db, await reader.ReadToEndAsync(ct), ct);
        }
        await tx.CommitAsync(ct);
    }
    public async Task EnsureUser(string user, CancellationToken ct, string? displayName = null)
    {
        var shown = string.IsNullOrWhiteSpace(displayName) ? null : displayName.Trim();
        if (shown is { Length: > 120 }) shown = shown[..120];
        await using var db = await Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var created = await Execute(db, "INSERT INTO hotcollect.users(id) VALUES(@u) ON CONFLICT DO NOTHING", ct, ("u", user));
        if (created > 0) foreach (var (kind, name) in new[] { ("wishlist", "Almak İstediklerim"), ("selling", "Satmayı Planladıklarım"), ("favorites", "Favorilerim") })
            await Execute(db, "INSERT INTO hotcollect.lists(id,user_id,name,kind) VALUES(@id,@u,@n,@k) ON CONFLICT(user_id,kind) DO NOTHING", ct, ("id", Guid.NewGuid()), ("u", user), ("n", name), ("k", kind));
        // Writes only when the Google name is new or changed.
        if (shown is not null)
            await Execute(db, "UPDATE hotcollect.users SET display_name=@n WHERE id=@u AND account_status<>'Deleted' AND display_name IS DISTINCT FROM @n", ct, ("u", user), ("n", shown));
        await tx.CommitAsync(ct);
    }
    public ValueTask DisposeAsync() => source.DisposeAsync();
}
