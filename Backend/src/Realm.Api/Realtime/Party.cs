using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>The DJ of a bar and its regulars, who are there every evening. Runs on the simulation loop.</summary>
public sealed class Party(WorldMap map)
{
    private static readonly (string Name, string Body, string[] Clothes)[] Crowd =
    [
        ("DJ Khoa", "male", ["vip_khoac_lua-1", "vip_quan_slim-1", "vip_giay_chelsea-1"]), ("Thảo My", "female", ["ao_so_mi-1", "chan_vay_xep_ly-1", "giay_bup_be-2"]), ("Hoàng Bách", "male", ["vip_khoac_lua-2", "vip_quan_slim-1", "vip_giay_chelsea-1"]),
        ("Khánh Vy", "female", ["phuc_vu-2", "giay_bup_be-2"]), ("Quang Huy", "male", ["ao_vest-2", "vip_quan_slim-1", "giay_the_thao-1"]), ("Bảo Trâm", "female", ["ao_so_mi-1", "chan_vay_xep_ly-1", "giay_the_thao-1"])
    ];
    private readonly List<(Actor Actor, bool Plays)> crowd = []; private bool on;
    /// <summary>Nobody while there is no party.</summary>
    public IEnumerable<Actor> People => on ? crowd.Select(c => c.Actor) : [];

    public void Open(Func<int, Interior> room, Func<string, string, string[]?, Actor> cast)
    {
        for (var i = 0; i < map.Lots.Count; i++)
        {
            if (map.Lots[i] is not { Kind: "bar", Building: not null }) continue; var n = 0;
            foreach (var (role, x, z, yaw) in room(i + 1).Medics)
            {
                var plays = role == "dj"; var who = Crowd[plays ? 0 : 1 + n++ % (Crowd.Length - 1)]; var a = cast(who.Name, who.Body, who.Clothes);
                // Dancers look at each other rather than all at the street.
                (a.X, a.Z, a.Yaw, a.Space, a.Motion) = (x, z, plays ? yaw : yaw + n * 2.1, i + 1, "dance"); crowd.Add((a, plays));
            }
        }
        Tick(CityClock.Minute(DateTimeOffset.UtcNow));
    }
    /// <summary>Once a second: between dances somebody claps or rests a moment.</summary>
    public void Tick(double minute)
    {
        on = Nightlife.On(minute); if (!on) return;
        foreach (var (a, plays) in crowd) if (!plays && Random.Shared.NextDouble() < 0.08) a.Motion = a.Motion == "dance" ? Random.Shared.Next(2) == 0 ? "clap" : "idle2" : "dance";
    }
}
