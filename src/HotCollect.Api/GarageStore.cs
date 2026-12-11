using Microsoft.Data.Sqlite;
using System.Text.Json;
namespace HotCollect;

public sealed class GarageStore
{
    readonly string connection;
    readonly JsonSerializerOptions json = new(JsonSerializerDefaults.Web);
    public GarageStore(string directory)
    {
        Directory.CreateDirectory(directory);
        connection = new SqliteConnectionStringBuilder { DataSource = Path.Combine(directory, "hotcollect.db") }.ToString();
        using var db = Open(); using var cmd = db.CreateCommand();
        cmd.CommandText = "CREATE TABLE IF NOT EXISTS garages(user_id TEXT PRIMARY KEY,body TEXT NOT NULL,version INTEGER NOT NULL)";
        cmd.ExecuteNonQuery();
    }
    SqliteConnection Open() { var db = new SqliteConnection(connection); db.Open(); return db; }
    public (Garage Garage, long Version) Read(string user)
    {
        using var db = Open(); using var cmd = db.CreateCommand();
        cmd.CommandText = "SELECT body,version FROM garages WHERE user_id=$id";
        cmd.Parameters.AddWithValue("$id", user); using var row = cmd.ExecuteReader();
        return row.Read() ? (JsonSerializer.Deserialize<Garage>(row.GetString(0), json) ?? new(), row.GetInt64(1)) : (new(), 0);
    }
    public bool Save(string user, Garage garage, long version)
    {
        using var db = Open(); using var cmd = db.CreateCommand();
        cmd.CommandText = "INSERT INTO garages(user_id,body,version) SELECT $id,$body,1 WHERE $version=0 OR EXISTS(SELECT 1 FROM garages WHERE user_id=$id) ON CONFLICT(user_id) DO UPDATE SET body=$body,version=garages.version+1 WHERE garages.version=$version";
        cmd.Parameters.AddWithValue("$id", user); cmd.Parameters.AddWithValue("$body", JsonSerializer.Serialize(garage, json)); cmd.Parameters.AddWithValue("$version", version);
        return cmd.ExecuteNonQuery() == 1;
    }
}
