using Dapper;
using Npgsql;

namespace Realm.Api.Realtime;

/// <summary>Ends the connection of whoever was banned or has signed out everywhere, while they are still in the city.</summary>
public sealed class Doorman(NpgsqlDataSource source, WorldServer world, ILogger<Doorman> logger) : BackgroundService
{
    public async Task CheckAsync()
    {
        var here = world.Users; if (here.Length == 0) return; await using var db = await source.OpenConnectionAsync();
        foreach (var user in (await db.QueryAsync<Guid>("SELECT u.id FROM users u WHERE u.id = ANY(@here) AND (u.status <> 'active' OR NOT EXISTS (SELECT 1 FROM user_sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > now()))", new { here })).ToArray()) world.Expel(user);
    }
    protected override async Task ExecuteAsync(CancellationToken stop) { using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30)); while (await timer.WaitForNextTickAsync(stop)) try { await CheckAsync(); } catch (Exception e) when (e is not OperationCanceledException) { logger.LogError(e, "Sessions could not be checked"); } }
}
