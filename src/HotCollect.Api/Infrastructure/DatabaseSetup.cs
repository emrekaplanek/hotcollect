using Npgsql;

namespace HotCollect.Infrastructure;

/// <summary>
/// Runs as a separate step (<c>--migrate</c>) with the owner connection: applies migrations, then creates or
/// updates the role the web application uses. The running application never sees the owner password.
/// </summary>
public static class DatabaseSetup
{
    // History and ledgers: the application may add rows but never change or remove them.
    static readonly string[] AppendOnly = ["audit", "access_history", "verification_history", "community_history", "photo_rewards", "ai_usage", "ai_refunds", "ai_point_spends", "balance_entries", "owner_identity", "missing_vehicle_evaluations"];
    // Only these tables have rows the application deletes. Add a table here when a feature needs it.
    static readonly string[] Deletable = ["collection_items", "instances", "lists", "list_items", "garage_spaces", "garage_space_items", "community_blocks", "content_likes", "content_media", "mobile_auth_codes", "mobile_sessions", "web_sessions", "apple_tokens", "analyses", "missing_vehicle_photos"];

    public static async Task Run(IConfiguration config, CancellationToken ct)
    {
        var app = config.GetConnectionString("Catalog") ?? throw new InvalidOperationException("ConnectionStrings__Catalog gerekli.");
        var owner = config.GetConnectionString("Migrations") is { Length: > 0 } value ? value : app;
        await using var database = new Database(owner);
        await database.Migrate(ct);
        var role = new NpgsqlConnectionStringBuilder(app); var admin = new NpgsqlConnectionStringBuilder(owner);
        if (role.Username == admin.Username)
        {
            Console.WriteLine("Uyarı: uygulama veritabanı sahibiyle bağlanıyor. Yetkiyi daraltmak için: python3 scripts/configure-local.py --harden");
            return;
        }
        if (role.Database != admin.Database || role.Host != admin.Host || role.Port != admin.Port) throw new InvalidOperationException("Uygulama ve migration bağlantıları aynı veritabanını göstermeli.");
        await using var db = await database.Open(ct);
        await Grant(db, role.Username!, role.Password ?? throw new InvalidOperationException("Uygulama rolü için parola gerekli."), ct);
        Console.WriteLine("Migration tamamlandı; uygulama rolünün yetkileri güncellendi.");
    }

    public static async Task Grant(NpgsqlConnection db, string role, string password, CancellationToken ct)
    {
        await using var tx = await db.BeginTransactionAsync(ct);
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(72915483)", ct);
        var existing = await Database.Query(db, "SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls OR EXISTS(SELECT 1 FROM pg_class c WHERE c.relowner=r.oid) AS powerful FROM pg_roles r WHERE rolname=@r", ct, ("r", role));
        // Never take over a role that already owns something or manages the server.
        if (existing.Count > 0 && existing[0]["powerful"] is true) throw new InvalidOperationException("Uygulama rolü yetkili bir hesap olamaz; ayrı bir rol adı seçin.");
        async Task Sql(string template, params (string, object?)[] args)
        {
            var sql = (string)(await Database.Query(db, $"SELECT format({template}) AS sql", ct, args))[0]["sql"]!;
            await Database.Execute(db, sql, ct);
        }
        await Sql($"'{(existing.Count == 0 ? "CREATE" : "ALTER")} ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',@r::text,@p::text", ("r", role), ("p", password));
        foreach (var statement in new[]
        {
            "REVOKE ALL ON ALL TABLES IN SCHEMA hotcollect,public FROM %1$I",
            "REVOKE CREATE ON SCHEMA hotcollect,public FROM %1$I",
            "GRANT USAGE ON SCHEMA hotcollect,public TO %1$I",
            // HotMigrator owns the catalogue; an admin may add a verified variant, nothing may be changed.
            "GRANT SELECT,INSERT ON public.catalog_variants TO %1$I",
        }) await Sql("@s::text,@r::text", ("s", statement), ("r", role));
        var relations = await Database.Query(db, "SELECT c.relname::text AS name,c.relkind='r' AS base FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='hotcollect' AND c.relkind IN ('r','v')", ct);
        foreach (var relation in relations)
        {
            var name = (string)relation["name"]!;
            var rights = relation["base"] is not true || name == "schema_versions" ? "SELECT"
                : AppendOnly.Contains(name) ? "SELECT,INSERT"
                : Deletable.Contains(name) ? "SELECT,INSERT,UPDATE,DELETE" : "SELECT,INSERT,UPDATE";
            await Sql($"'GRANT {rights} ON hotcollect.%I TO %I',@t::text,@r::text", ("t", name), ("r", role));
        }
        // The one way to remove ledger and history rows: erasing a whole account at its owner's request.
        await Sql("'GRANT EXECUTE ON FUNCTION hotcollect.erase_account(text) TO %I',@r::text", ("r", role));
        await tx.CommitAsync(ct);
    }
}
