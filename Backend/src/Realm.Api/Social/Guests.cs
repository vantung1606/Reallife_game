using System.Collections.Concurrent;

namespace Realm.Api.Social;

/// <summary>Who may walk into somebody else's house, and until when. Lives in memory: an invitation is for now, not for ever.</summary>
public sealed class Guests(TimeProvider time)
{
    public static readonly TimeSpan Lasts = TimeSpan.FromMinutes(30);
    private readonly ConcurrentDictionary<(Guid Guest, Guid Parcel), DateTimeOffset> open = new();

    public void Invite(Guid guest, Guid parcel) => open[(guest, parcel)] = time.GetUtcNow() + Lasts;
    public bool Welcome(Guid guest, Guid parcel)
    {
        if (!open.TryGetValue((guest, parcel), out var until)) return false; if (until > time.GetUtcNow()) return true;
        open.TryRemove((guest, parcel), out _); return false;
    }
    public void Withdraw(Guid parcel, Guid? guest = null) { foreach (var key in open.Keys) if (key.Parcel == parcel && (guest is null || key.Guest == guest)) open.TryRemove(key, out _); }
}
