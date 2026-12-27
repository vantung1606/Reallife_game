using Dapper;
using Npgsql;
using Realm.Api.Characters;
using Realm.Api.Common;
using Realm.Api.Jobs;
using Realm.Api.World;
using Realm.Domain;

namespace Realm.Api.Realtime;

/// <summary>A checkup under way. Step: how many of the three stops are done.</summary>
public sealed class Exam { public int Step; public bool Periodic; public (int Pulse, int Systolic, int Diastolic) Reading; }

/// <summary>Checkups at the hospital: the desk, the nurse who measures, and the doctor. The steps run on the simulation loop; only the database work happens elsewhere.</summary>
public sealed class Clinic(WorldMap map, NpgsqlDataSource source)
{
    /// <summary>The stops in their order: what is done there, what the button says and how many seconds it takes.</summary>
    public static readonly (string Action, string Label, double Seconds)[] Steps = [("register", "Đăng ký khám", 2.5), ("measure", "Đo mạch và huyết áp", 5), ("doctor", "Gặp bác sĩ", 6)];
    private readonly List<(Actor Actor, string Role)> staff = [];
    public IEnumerable<Actor> People => staff.Select(s => s.Actor);
    /// <summary>Asks the simulation to show words over somebody's head.</summary>
    public event Action<Actor, string>? Said;

    /// <summary>A nurse and a doctor for every hospital. Call when residents are known, whose faces they share.</summary>
    public void Open(Func<int, Interior> room, Func<string, string, string[]?, Actor> cast)
    {
        for (var i = 0; i < map.Lots.Count; i++)
        {
            if (map.Lots[i] is not { Kind: "hospital", Building: not null }) continue;
            foreach (var (role, x, z, yaw) in room(i + 1).Medics)
            {
                var nurse = role == "measure"; var a = cast(nurse ? "Y tá Lan" : "Bác sĩ Minh", nurse ? "female" : "male", nurse ? ["y_ta-1", "mu_y_ta-1", "giay_the_thao-1"] : ["bac_si-1", "giay_the_thao-1"]);
                (a.X, a.Z, a.Yaw, a.Space) = (x, z, yaw, i + 1); staff.Add((a, role));
            }
        }
    }
    private void Say(int space, string role, string text) { foreach (var (a, r) in staff) if (a.Space == space && r == role) Said?.Invoke(a, text); }

    /// <summary>Tells the player which stop comes next; nothing outside a hospital.</summary>
    public static void Tell(Client c)
    {
        if (c.Room is not { } room || room.Stations.FirstOrDefault(s => s.Action == Steps[c.Exam?.Step ?? 0].Action) is not { } next) return;
        c.Send(new { t = "clinic", step = c.Exam?.Step ?? 0, steps = Steps.Select(s => s.Label), station = next.Id, periodic = c.Exam?.Periodic });
    }
    /// <summary>Uses a stop. begin: starts something that takes time; run: does something away from the loop.</summary>
    public bool Use(Client c, Station s, Action<Client, Station, double, string, Action> begin, Action<Client, Func<Task<Action>>> run)
    {
        var at = Array.FindIndex(Steps, q => q.Action == s.Action); if (at < 0) return false; var space = c.Actor.Space; var due = c.Exam?.Step ?? 0;
        if (at != due) { c.Send(new { t = "notice", text = due == 0 ? "Bạn đăng ký ở quầy trước nhé." : at < due ? $"Bước này xong rồi. Tiếp theo: {Steps[due].Label.ToLowerInvariant()}." : "Bạn đo mạch và huyết áp trước đã, rồi bác sĩ mới khám." }); Tell(c); return true; }
        if (c.Shift is not null) { c.Send(new { t = "notice", text = "Bạn đang trong ca làm. Xong ca rồi hãy khám." }); return true; }
        switch (at)
        {
            case 0:
                begin(c, s, Steps[0].Seconds, "talk", () => run(c, async () =>
                {
                    await using var db = await source.OpenConnectionAsync(); var periodic = await DueAsync(db, c.CharacterId) <= DateTimeOffset.UtcNow;
                    if (!periodic && await db.ExecuteScalarAsync<long>(Purse, new { id = c.CharacterId }) < Health.Price) throw AppException.Conflict("insufficient_funds", $"Khám ngoài kỳ tốn {Health.Price / 100} RC, bạn không đủ tiền mặt.");
                    return () => { c.Exam = new() { Step = 1, Periodic = periodic }; c.Send(new { t = "notice", text = periodic ? "Khám định kỳ, thành phố trả tiền. Mời bạn qua bàn y tá." : $"Khám ngoài kỳ, {Health.Price / 100} RC, trả khi khám xong. Mời bạn qua bàn y tá." }); Tell(c); };
                })); break;
            case 1:
                Say(space, "measure", "Bạn đứng yên một chút nhé.");
                begin(c, s, Steps[1].Seconds, "idle", () => { if (c.Exam is not { } e) return; var r = e.Reading = Health.Measure(c.Health, c.Needs, c.Energy, Random.Shared.NextDouble()); e.Step = 2; Say(space, "measure", $"Mạch {r.Pulse}, huyết áp {r.Systolic}/{r.Diastolic}. Bạn qua gặp bác sĩ nhé."); Tell(c); }); break;
            default:
                Say(space, "doctor", "Để tôi xem nào.");
                begin(c, s, Steps[2].Seconds, "talk", () => run(c, async () =>
                {
                    if (c.Exam is not { } e) return () => { }; var (before, findings) = (c.Health, Health.Look(c.Health, c.Needs, c.Energy)); await RecordAsync(c, e, before, findings); var after = Health.Treated(before);
                    return () =>
                    {
                        c.Exam = null; c.Health = after; Activities.Feel(c, c.Needs.Plus(mood: 5)); Say(space, "doctor", findings.Length == 0 ? "Bạn khỏe lắm, cứ giữ vậy nhé." : $"{findings[0].Name}. {findings[0].Advice}");
                        c.Send(new { t = "clinic", step = 3, steps = Steps.Select(q => q.Label), station = (int?)null, periodic = e.Periodic, result = new { before = Math.Round(before), after = Math.Round(after), state = Health.State(after), e.Reading.Pulse, e.Reading.Systolic, e.Reading.Diastolic, findings, paid = e.Periodic ? 0 : Health.Price, due = DateTimeOffset.UtcNow + Health.Every } });
                        if (!e.Periodic) c.Send(new { t = "money" });
                    };
                })); break;
        }
        return true;
    }
    private const string Purse = "SELECT coalesce((SELECT a.balance FROM wallets w JOIN ledger_accounts a ON a.id = w.ledger_account_id WHERE w.character_id = @id), 0)::bigint";
    /// <summary>When the city pays for a checkup again. At once for somebody who never had one.</summary>
    private static async Task<DateTimeOffset> DueAsync(NpgsqlConnection db, Guid character) => await db.ExecuteScalarAsync<DateTime?>("SELECT max(at) FROM checkups WHERE character_id = @character AND periodic", new { character }) is { } last ? new DateTimeOffset(DateTime.SpecifyKind(last, DateTimeKind.Utc)) + Health.Every : DateTimeOffset.MinValue;
    private async Task RecordAsync(Client c, Exam e, double before, Finding[] findings)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var id = Guid.NewGuid();
        // Two checkups of one character wait for each other, or both would be free.
        await db.ExecuteAsync("SELECT 1 FROM characters WHERE id = @CharacterId FOR UPDATE", new { c.CharacterId }); if (e.Periodic && await DueAsync(db, c.CharacterId) > DateTimeOffset.UtcNow) throw AppException.Conflict("not_due", "Bạn vừa khám định kỳ rồi.");
        var paid = e.Periodic ? null : await JobService.TransferAsync(db, c.UserId, c.CharacterId, -Health.Price, "purchase", $"checkup:{id}", "Khám bệnh");
        var after = Health.Treated(before); await db.ExecuteAsync("INSERT INTO checkups(id, character_id, periodic, price, before_value, after_value, pulse, systolic, diastolic, findings, ledger_transaction_id) VALUES (@id, @CharacterId, @Periodic, @price, @before, @after, @Pulse, @Systolic, @Diastolic, @codes, @paid)",
            new { id, c.CharacterId, e.Periodic, price = e.Periodic ? 0 : Health.Price, before = (int)Math.Round(before), after = (int)Math.Round(after), e.Reading.Pulse, e.Reading.Systolic, e.Reading.Diastolic, codes = findings.Select(f => f.Code).ToArray(), paid });
        await db.ExecuteAsync("UPDATE character_stats SET value = @value, updated_at = now() WHERE character_id = @CharacterId AND stat_key = @Key", new { value = Math.Round((decimal)after, 2), c.CharacterId, Health.Key }); await tx.CommitAsync();
    }
    /// <summary>A word to somebody whose free checkup is due, but not on the first day in the city.</summary>
    public async Task RemindAsync(Client c)
    {
        await using var db = await source.OpenConnectionAsync(); if (await db.ExecuteScalarAsync<bool>("SELECT created_at > now() - interval '1 day' FROM characters WHERE id = @CharacterId", new { c.CharacterId }) || await DueAsync(db, c.CharacterId) > DateTimeOffset.UtcNow) return;
        c.Send(new { t = "notice", text = "Đã tới kỳ khám sức khỏe. Ghé bệnh viện khám miễn phí nhé." });
    }

    private sealed record Row { public DateTime At { get; init; } public bool Periodic { get; init; } public long Price { get; init; } public int BeforeValue { get; init; } public int AfterValue { get; init; } public int Pulse { get; init; } public int Systolic { get; init; } public int Diastolic { get; init; } public string[] Findings { get; init; } = []; }
    /// <summary>What the health page shows.</summary>
    /// <param name="playing">The player, if they are in the city: then what is true now counts, not what was saved.</param>
    public async Task<object> PageAsync(Guid user, Guid character, Client? playing)
    {
        await using var db = await source.OpenConnectionAsync(); await CharacterService.EnsureOwnedAsync(db, user, character); var due = await DueAsync(db, character);
        var value = playing?.Health ?? (double)(await db.ExecuteScalarAsync<decimal?>("SELECT value FROM character_stats WHERE character_id = @character AND stat_key = @Key", new { character, Health.Key }) ?? 100);
        var past = await db.QueryAsync<Row>("SELECT at, periodic, price, before_value, after_value, pulse, systolic, diastolic, findings FROM checkups WHERE character_id = @character ORDER BY at DESC LIMIT 5", new { character });
        return new
        {
            value = Math.Round(value), state = Health.State(value), pay = Health.PayPercent(value), signs = playing is null ? [] : Health.Look(value, playing.Needs, playing.Energy), free = due <= DateTimeOffset.UtcNow, due = due <= DateTimeOffset.UtcNow ? (DateTimeOffset?)null : due, everyDays = Health.Every.TotalDays, price = Health.Price,
            past = past.Select(r => new { r.At, r.Periodic, r.Price, before = r.BeforeValue, after = r.AfterValue, r.Pulse, r.Systolic, r.Diastolic, findings = Health.All.Where(f => r.Findings.Contains(f.Code)).Select(f => f.Name) })
        };
    }
}
