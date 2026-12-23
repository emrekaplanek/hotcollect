using System.Text.Json;
using Npgsql;
using NpgsqlTypes;
namespace HotCollect.Infrastructure;

public sealed class Database : IAsyncDisposable
{
    readonly NpgsqlDataSource source;
    public Database(IConfiguration config) : this(config.GetConnectionString("Catalog") ?? throw new InvalidOperationException("ConnectionStrings__Catalog gerekli.")) { }
    internal Database(string connection) => source = NpgsqlDataSource.Create(connection);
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
    /// <summary>Search text for ILIKE: user input never acts as a wildcard.</summary>
    public static string Like(string? value) => (value ?? "").Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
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
    public async Task EnsureUser(string user, CancellationToken ct, string? displayName = null, string? picture = null)
    {
        var shown = string.IsNullOrWhiteSpace(displayName) ? null : displayName.Trim();
        if (shown is { Length: > 120 }) shown = shown[..120];
        await using var db = await Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var created = await Execute(db, "INSERT INTO hotcollect.users(id) VALUES(@u) ON CONFLICT DO NOTHING", ct, ("u", user));
        if (created > 0) foreach (var (kind, name) in new[] { ("wishlist", "Almak İstediklerim"), ("selling", "Satmayı Planladıklarım"), ("favorites", "Favorilerim") })
            await Execute(db, "INSERT INTO hotcollect.lists(id,user_id,name,kind) VALUES(@id,@u,@n,@k) ON CONFLICT(user_id,kind) DO NOTHING", ct, ("id", Guid.NewGuid()), ("u", user), ("n", name), ("k", kind));
        if(created>0) { await EnsureGarage(db,user,ct); await Execute(db,"INSERT INTO hotcollect.garage_spaces(id,user_id,name,is_default) VALUES(@id,@u,'Garajım',true)",ct,("id",Guid.NewGuid()),("u",user)); }
        // Writes only when the Google name is new or changed.
        if (shown is not null)
            await Execute(db, "UPDATE hotcollect.users SET display_name=@n WHERE id=@u AND account_status<>'Deleted' AND display_name IS DISTINCT FROM @n", ct, ("u", user), ("n", shown));
        // Google avatar URL (already restricted to Google's image host) shown on community cards.
        if (picture is not null)
            await Execute(db, "UPDATE hotcollect.users SET picture_url=@p WHERE id=@u AND account_status<>'Deleted' AND picture_url IS DISTINCT FROM @p", ct, ("u", user), ("p", picture));
        await tx.CommitAsync(ct);
    }
    public static async Task EnsureGarage(NpgsqlConnection db,string user,CancellationToken ct)
    {
        await Execute(db,"INSERT INTO hotcollect.garages(user_id,username,slug,display_name,name,public,version,generated,published_at) SELECT id,'hc-'||replace(public_id::text,'-',''),'hc-'||replace(public_id::text,'-',''),'Koleksiyoncu '||upper(left(public_id::text,4)),'Mini Garajım',true,0,true,now() FROM hotcollect.users WHERE id=@u AND account_status='Active' ON CONFLICT(user_id) DO NOTHING",ct,("u",user));
        await Execute(db,"INSERT INTO hotcollect.garage_addresses(kind,address,user_id) SELECT 'u',username,user_id FROM hotcollect.garages WHERE user_id=@u UNION ALL SELECT 'garaj',slug,user_id FROM hotcollect.garages WHERE user_id=@u ON CONFLICT DO NOTHING",ct,("u",user));
    }
    public ValueTask DisposeAsync() => source.DisposeAsync();
}
