using System.Globalization;
using System.Text;
using Dapper;
using Npgsql;
using Realm.Domain;

namespace Realm.Api.Admin;

/// <summary>What was sold for real money, in words for the owner. Counts only transfers that paid for an order; money that fits none is told apart, because it still has to be settled by hand. Days are those of Viet Nam.</summary>
public sealed class SalesReport(NpgsqlDataSource source)
{
    public const int Page = 10;
    private const string Zone = "'Asia/Ho_Chi_Minh'", Paid = "FROM gem_payments p JOIN gem_orders o ON o.code = p.order_code JOIN users u ON u.id = o.user_id LEFT JOIN characters c ON c.id = o.character_id WHERE p.outcome = 'paid'";
    private static readonly NumberFormatInfo Viet = new() { NumberDecimalSeparator = ",", NumberGroupSeparator = "." };
    private sealed record Sums { public long Today { get; init; } public long Yesterday { get; init; } public long Week { get; init; } public long Month { get; init; } public long Before { get; init; } public long All { get; init; } public int TodayCount { get; init; } public int MonthCount { get; init; } public int Count { get; init; } public int Buyers { get; init; } }
    private sealed record Sale { public long Id { get; init; } public string Code { get; init; } = ""; public string Pack { get; init; } = ""; public int Gems { get; init; } public long Amount { get; init; } public string Who { get; init; } = ""; public string? Hero { get; init; } public DateTime At { get; init; } }

    /// <summary>The name of a pack of diamonds or a bundle.</summary>
    public static string NameOf(string pack, int gems) => Bundle.All.FirstOrDefault(b => b.Code == pack)?.Name ?? $"{gems} kim cương";
    public static string Dong(long n) => n.ToString("#,0", Viet) + "đ";
    private static string Safe(string s) => s.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;");

    public async Task<string> RevenueAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var s = await db.QuerySingleAsync<Sums>($"""
            WITH t AS (SELECT p.amount_vnd AS amount, o.user_id, (p.received_at AT TIME ZONE {Zone})::date AS day, (now() AT TIME ZONE {Zone})::date AS today {Paid})
            SELECT coalesce(sum(amount) FILTER (WHERE day = today), 0)::bigint AS today, coalesce(sum(amount) FILTER (WHERE day = today - 1), 0)::bigint AS yesterday, coalesce(sum(amount) FILTER (WHERE day > today - 7), 0)::bigint AS week,
              coalesce(sum(amount) FILTER (WHERE date_trunc('month', day) = date_trunc('month', today)), 0)::bigint AS month, coalesce(sum(amount) FILTER (WHERE date_trunc('month', day) = date_trunc('month', today) - interval '1 month'), 0)::bigint AS before,
              coalesce(sum(amount), 0)::bigint AS all, (count(*) FILTER (WHERE day = today))::int AS today_count, (count(*) FILTER (WHERE date_trunc('month', day) = date_trunc('month', today)))::int AS month_count, count(*)::int AS count, count(DISTINCT user_id)::int AS buyers FROM t
            """);
        var days = (await db.QueryAsync<(DateTime Day, long Amount)>($"""
            SELECT d.day::timestamp, coalesce(sum(t.amount), 0)::bigint FROM generate_series((now() AT TIME ZONE {Zone})::date - 6, (now() AT TIME ZONE {Zone})::date, interval '1 day') AS d(day)
            LEFT JOIN (SELECT p.amount_vnd AS amount, (p.received_at AT TIME ZONE {Zone})::date AS day {Paid}) t ON t.day = d.day::date GROUP BY d.day ORDER BY d.day
            """)).ToArray();
        var packs = await db.QueryAsync<(string Pack, int Gems, int Count, long Amount)>($"SELECT o.pack, max(o.gems), count(*)::int, sum(p.amount_vnd)::bigint {Paid} GROUP BY o.pack ORDER BY 4 DESC LIMIT 6");
        var top = await db.QueryAsync<(string Who, int Count, long Amount)>($"SELECT u.username::text, count(*)::int, sum(p.amount_vnd)::bigint {Paid} GROUP BY u.id, u.username ORDER BY 3 DESC LIMIT 5");
        var (odd, oddSum) = await db.QuerySingleAsync<(int, long)>("SELECT count(*)::int, coalesce(sum(amount_vnd), 0)::bigint FROM gem_payments WHERE outcome <> 'paid'"); var most = Math.Max(1, days.Max(d => d.Amount));

        var b = new StringBuilder("📈 <b>Doanh thu</b>\n");
        b.AppendLine($"• Hôm nay: <b>{Dong(s.Today)}</b> ({s.TodayCount} đơn)").AppendLine($"• Hôm qua: {Dong(s.Yesterday)}").AppendLine($"• 7 ngày: <b>{Dong(s.Week)}</b>").AppendLine($"• Tháng này: <b>{Dong(s.Month)}</b> ({s.MonthCount} đơn)").AppendLine($"• Tháng trước: {Dong(s.Before)}").AppendLine($"• Tất cả: <b>{Dong(s.All)}</b> ({s.Count} đơn, {s.Buyers} người mua)");
        b.AppendLine("\n<b>7 ngày qua</b>"); foreach (var (day, amount) in days) b.AppendLine($"<code>{day:dd/MM} {new string('█', (int)Math.Ceiling(8.0 * amount / most)),-8} {Dong(amount)}</code>");
        if (s.Count > 0) { b.AppendLine("\n<b>Bán chạy</b>"); foreach (var p in packs) b.AppendLine($"• {Safe(NameOf(p.Pack, p.Gems))}: {p.Count} đơn, {Dong(p.Amount)}"); b.AppendLine("\n<b>Mua nhiều nhất</b>"); foreach (var t in top) b.AppendLine($"• {Safe(t.Who)}: {Dong(t.Amount)} ({t.Count} đơn)"); }
        if (odd > 0) b.AppendLine($"\n⚠️ {odd} lần chuyển ({Dong(oddSum)}) chưa khớp đơn nào, không tính vào trên. Xem <code>/topup</code>.");
        return b.ToString();
    }

    /// <summary>One page of what was bought, newest first, and whether there are more. who: part of the name of an account or a character.</summary>
    public async Task<(string Text, bool More)> HistoryAsync(int from, string who)
    {
        await using var db = await source.OpenConnectionAsync(); var like = "%" + who.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_") + "%";
        var rows = (await db.QueryAsync<Sale>($"""
            SELECT p.provider_id AS id, o.code, o.pack, o.gems, p.amount_vnd AS amount, u.username::text AS who, c.name::text AS hero, p.received_at AT TIME ZONE {Zone} AS at {Paid}
              AND (@who = '' OR u.username::text ILIKE @like OR EXISTS (SELECT 1 FROM characters x WHERE x.user_id = u.id AND x.name::text ILIKE @like)) ORDER BY p.received_at DESC, p.provider_id DESC LIMIT @n OFFSET @from
            """, new { who, like, n = Page + 1, from = Math.Max(0, from) })).ToArray();
        var title = "🧾 <b>Lịch sử mua</b>" + (who.Length > 0 ? $" · {Safe(who)}" : ""); if (rows.Length == 0) return (title + "\n" + (from > 0 ? "Hết rồi." : who.Length > 0 ? "Người này chưa mua gì." : "Chưa có ai mua gì."), false);
        return (title + "\n" + string.Join("\n", rows.Take(Page).Select((r, i) => $"{from + i + 1}. <b>{Dong(r.Amount)}</b> · {Safe(NameOf(r.Pack, r.Gems))}\n   {Safe(r.Who)}{(r.Hero is { } h ? $" ({Safe(h)})" : "")} · {r.At:dd/MM HH:mm} · {(r.Id < 0 ? "duyệt tay" : "tự động")}\n   <code>{r.Code}</code>")), rows.Length > Page);
    }
}
