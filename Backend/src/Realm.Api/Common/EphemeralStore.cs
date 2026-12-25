using System.Collections.Concurrent;
using StackExchange.Redis;

namespace Realm.Api.Common;

/// <summary>Short-lived counters and one-time values. Memory suits one API process; Redis is needed for several.</summary>
public interface IEphemeralStore
{
    Task<long> IncrementAsync(string key, TimeSpan lifetime);
    Task SetAsync(string key, string value, TimeSpan lifetime);
    /// <summary>Reads and deletes in one step, so a value can be used only once.</summary>
    Task<string?> TakeAsync(string key);
    Task PingAsync();
}

public sealed class RedisStore(IConnectionMultiplexer redis) : IEphemeralStore
{
    private const string Script = "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end; return n";
    public async Task<long> IncrementAsync(string key, TimeSpan lifetime) => (long)await redis.GetDatabase().ScriptEvaluateAsync(Script, [new RedisKey(key)], [(long)lifetime.TotalMilliseconds]);
    public Task SetAsync(string key, string value, TimeSpan lifetime) => redis.GetDatabase().StringSetAsync(key, value, lifetime);
    public async Task<string?> TakeAsync(string key) => await redis.GetDatabase().StringGetDeleteAsync(key);
    public Task PingAsync() => redis.GetDatabase().PingAsync();
}

public sealed class MemoryStore(TimeProvider time) : IEphemeralStore
{
    private sealed record Entry(long Count, string? Value, DateTimeOffset Expires);
    private readonly ConcurrentDictionary<string, Entry> entries = new();
    private long operations;

    public Task<long> IncrementAsync(string key, TimeSpan lifetime)
    {
        Sweep();
        var now = time.GetUtcNow();
        return Task.FromResult(entries.AddOrUpdate(key, _ => new(1, null, now + lifetime), (_, e) => e.Expires <= now ? new(1, null, now + lifetime) : e with { Count = e.Count + 1 }).Count);
    }
    public Task SetAsync(string key, string value, TimeSpan lifetime) { Sweep(); entries[key] = new(0, value, time.GetUtcNow() + lifetime); return Task.CompletedTask; }
    public Task<string?> TakeAsync(string key) => Task.FromResult(entries.TryRemove(key, out var e) && e.Expires > time.GetUtcNow() ? e.Value : null);
    public Task PingAsync() => Task.CompletedTask;

    private void Sweep()
    {
        if (Interlocked.Increment(ref operations) % 1024 != 0) return;
        var now = time.GetUtcNow();
        foreach (var pair in entries) if (pair.Value.Expires <= now) entries.TryRemove(pair);
    }
}
