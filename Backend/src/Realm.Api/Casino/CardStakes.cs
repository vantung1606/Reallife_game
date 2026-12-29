using Npgsql;
using Dapper;
using Realm.Api.Common;
using Rules = Realm.Domain.Casino;

namespace Realm.Api.Casino;

/// <summary>Chips on the card tables. They are the free chips of the casino, never money: what somebody could lose in a game is set aside when the cards are dealt, and handed out again when it is over. A game that the server did not live to see is given back at the next start (CasinoService.ReturnAsync).</summary>
public sealed class CardStakes(NpgsqlDataSource source)
{
    private const string Today = "(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";
    /// <summary>The chips of somebody who sits down. The gift of the day is theirs without asking, as at the door of the casino.</summary>
    public async Task<(long Chips, bool Gift)> SitAsync(Guid who)
    {
        await using var db = await source.OpenConnectionAsync(); var gift = await GiftAsync(db, who); return (await ChipsAsync(db, who), gift);
    }
    private static async Task<bool> GiftAsync(NpgsqlConnection db, Guid who) => await db.ExecuteAsync($"INSERT INTO casino_chips(character_id, balance, gifted_on) VALUES (@who, @Gift, {Today}) ON CONFLICT (character_id) DO UPDATE SET balance = casino_chips.balance + @Gift, gifted_on = {Today} WHERE casino_chips.gifted_on IS DISTINCT FROM {Today}", new { who, Rules.Gift }) > 0;
    private static Task<long> ChipsAsync(NpgsqlConnection db, Guid who) => db.ExecuteScalarAsync<long>("SELECT coalesce((SELECT balance FROM casino_chips WHERE character_id = @who), 0)", new { who });
    /// <summary>Sets the same number of chips aside for everybody, or for nobody: then it names who cannot, and why.</summary>
    public async Task<(IReadOnlyDictionary<Guid, (Guid Round, long Chips)>? Rounds, Guid Who, string Why)> HoldAsync(IReadOnlyList<Guid> people, long chips, Guid game)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var rounds = new Dictionary<Guid, (Guid, long)>(); foreach (var who in people.Order())
            try { /* the cards may be dealt before the gift of the day has arrived */ await GiftAsync(db, who); if (await CasinoService.StakeAsync(db, who, "tienlen", chips, $"tienlen:{game}") is not { } round) return (null, who, "Ván này đã chia rồi."); rounds[who] = (round, await ChipsAsync(db, who)); } catch (AppException e) { return (null, who, e.Message); }
        await tx.CommitAsync(); return (rounds, default, "");
    }
    /// <summary>Hands out what was set aside, more or less what was won or lost, once for every round.</summary>
    public async Task<IReadOnlyDictionary<Guid, long>> PayAsync(IReadOnlyList<(Guid Who, Guid Round, long Held, long Net, string Result)> all)
    {
        await using var db = await source.OpenConnectionAsync(); await using var tx = await db.BeginTransactionAsync(); var left = new Dictionary<Guid, long>(); foreach (var p in all.OrderBy(p => p.Who)) { await CasinoService.CloseAsync(db, p.Round, p.Held, p.Held + p.Net, new { result = p.Result }); left[p.Who] = await ChipsAsync(db, p.Who); } await tx.CommitAsync(); return left;
    }
    /// <summary>What everybody wins or loses in chips: so many for a point, but nobody loses more than was set aside, and then the winners share what there is.</summary>
    public static long[] Split(IReadOnlyList<int> points, long stake, long held)
    {
        var lost = points.Select(p => p < 0 ? Math.Min(held, -p * stake) : 0).ToArray(); var pot = lost.Sum(); var won = points.Where(p => p > 0).Sum(); if (won == 0) return new long[points.Count]; var share = points.Select((p, i) => p > 0 ? pot * p / won : -lost[i]).ToArray(); var rest = -share.Sum(); if (rest != 0) share[points.ToList().IndexOf(points.Max())] += rest; return share;
    }
}
