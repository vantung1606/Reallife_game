using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Channels;
using Dapper;
using Npgsql;
using Realm.Api.City;
using Realm.Api.Events;
using Realm.Api.Realtime;
using Realm.Api.Vehicles;
using Realm.Api.World;
using Realm.Domain;
using Realm.Domain.Farming;
using Realm.Domain.Racing;

namespace Realm.Api.Admin;

/// <summary>
/// Optional Telegram Admin Bot integrated into the API server using pure HttpClient long polling (no extra NuGet packages).
/// Configured solely via environment variables:
///   Realm__Telegram__BotToken (or TELEGRAM_BOT_TOKEN)
///   Realm__Telegram__AdminChatId (or TELEGRAM_ADMIN_CHAT_ID, comma-separated user/chat IDs)
///   Realm__Telegram__Api (optional: a Bot API server of one's own, also used by tests)
/// Silently disabled when either value is missing.
/// </summary>
public sealed class TelegramAdminBot(
    IConfiguration config,
    NpgsqlDataSource source,
    WorldServer world,
    CityState city,
    CityOffice office,
    Garage garage,
    Festivals festivals,
    WorldMap map,
    Realm.Api.Diamonds.TopUps topUps,
    SalesReport sales,
    ILogger<TelegramAdminBot> logger) : BackgroundService
{
    private static readonly NumberFormatInfo Viet = new() { NumberDecimalSeparator = ",", NumberGroupSeparator = "." };
    private static readonly TimeSpan AlertInterval = TimeSpan.FromSeconds(60);

    private sealed record UserRow
    {
        public Guid Id { get; init; }
        public string Username { get; init; } = "";
        public string Email { get; init; } = "";
        public string Status { get; init; } = "";
        public string DisplayName { get; init; } = "";
        public DateTime CreatedAt { get; init; }
        public DateTime? LastLoginAt { get; init; }
        public int Gems { get; init; }
        public int CharacterCount { get; init; }
        public string RolesText { get; init; } = "";
    }

    private sealed record CharRow
    {
        public Guid Id { get; init; }
        public string Name { get; init; } = "";
        public int Age { get; init; }
        public long CashCents { get; init; }
        public int ParcelCount { get; init; }
        public double LastX { get; init; }
        public double LastZ { get; init; }
    }

    private sealed record WhereRow
    {
        public Guid Id { get; init; }
        public string Username { get; init; } = "";
        public string Name { get; init; } = "";
        public double LastX { get; init; }
        public double LastZ { get; init; }
        public DateTime? LastSeenAt { get; init; }
    }

    private sealed record PaymentRow
    {
        public long ProviderId { get; init; }
        public string? OrderCode { get; init; }
        public long AmountVnd { get; init; }
        public string Outcome { get; init; } = "";
        public string Content { get; init; } = "";
        public DateTime ReceivedAt { get; init; }
    }

    private sealed record IncidentRow
    {
        public Guid Id { get; init; }
        public string Kind { get; init; } = "";
        public int Severity { get; init; }
        public string Status { get; init; } = "";
        public DateTime CreatedAt { get; init; }
    }

    private sealed record AuditRow
    {
        public long Id { get; init; }
        public string Action { get; init; } = "";
        public string? EntityType { get; init; }
        public string? EntityId { get; init; }
        public string? Actor { get; init; }
        public DateTime CreatedAt { get; init; }
    }

    private sealed record NewUserAlert
    {
        public string Username { get; init; } = "";
        public string DisplayName { get; init; } = "";
        public DateTime CreatedAt { get; init; }
    }

    private sealed record TargetUser
    {
        public Guid Id { get; init; }
        public string Status { get; init; } = "";
    }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        var token = FirstNonEmpty(config["Realm:Telegram:BotToken"], config["TELEGRAM_BOT_TOKEN"]);
        var rawAdmins = FirstNonEmpty(config["Realm:Telegram:AdminChatId"], config["TELEGRAM_ADMIN_CHAT_ID"]);
        var admins = ParseAdminIds(rawAdmins);
        if (string.IsNullOrEmpty(token) || admins.Count == 0)
        {
            logger.LogInformation("Telegram admin bot disabled (missing bot token or admin chat ID)");
            return;
        }

        var apiBase = $"{(FirstNonEmpty(config["Realm:Telegram:Api"], null) ?? "https://api.telegram.org").TrimEnd('/')}/bot{token}/";
        using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(45) };

        // Delay briefly on boot so DB pools and world state are ready.
        await Task.Delay(TimeSpan.FromSeconds(3), stop);
        await RegisterCommandsAsync(http, apiBase, stop);

        var (lastUserAt, lastIncidentAt) = await SeedWatchCursorsAsync(stop);
        var startupText = await BuildStatusAsync();
        await BroadcastAdminsAsync(http, apiBase, admins, "🟢 <b>REALM Server đã khởi động</b>\n\n" + startupText, MenuKeyboard(), stop);

        // Money is told at once, beside the long wait for the next message.
        var money = Channel.CreateBounded<Realm.Api.Diamonds.Receipt>(new BoundedChannelOptions(200) { FullMode = BoundedChannelFullMode.DropOldest });
        void Heard(Realm.Api.Diamonds.Receipt r) => money.Writer.TryWrite(r);
        topUps.Settled += Heard; using var _ = stop.Register(() => { topUps.Settled -= Heard; money.Writer.TryComplete(); });
        var telling = Task.Run(async () => { await foreach (var r in money.Reader.ReadAllAsync(CancellationToken.None)) try { await BroadcastAdminsAsync(http, apiBase, admins, await ReceiptTextAsync(r), SalesKeyboard(), stop); } catch (OperationCanceledException) { return; } catch (Exception e) { logger.LogWarning(e, "Could not tell about a payment"); } }, stop);

        long offset = 0;
        var nextAlert = DateTimeOffset.UtcNow + AlertInterval;

        while (!stop.IsCancellationRequested)
        {
            try
            {
                var url = $"{apiBase}getUpdates?timeout=25&offset={offset}&allowed_updates=%5B%22message%22,%22callback_query%22%5D";
                using var resp = await http.GetAsync(url, stop);
                if (resp.StatusCode == HttpStatusCode.Conflict)
                {
                    // Another instance is briefly finishing shutdown during zero-downtime deploy.
                    await Task.Delay(TimeSpan.FromSeconds(5), stop);
                    continue;
                }
                if (!resp.IsSuccessStatusCode)
                {
                    logger.LogWarning("Telegram getUpdates returned {Status}", (int)resp.StatusCode);
                    await Task.Delay(TimeSpan.FromSeconds(4), stop);
                    continue;
                }

                var raw = await resp.Content.ReadAsStringAsync(stop);
                var root = JsonNode.Parse(raw);
                var updates = root?["result"]?.AsArray();
                if (updates is not null)
                {
                    foreach (var upd in updates)
                    {
                        var updateId = upd?["update_id"]?.GetValue<long>() ?? 0;
                        if (updateId >= offset) offset = updateId + 1;
                        if (upd is not null) await HandleUpdateAsync(http, apiBase, admins, upd, stop);
                    }
                }
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested)
            {
                break;
            }
            catch (Exception e)
            {
                logger.LogWarning(e, "Telegram polling error");
                try { await Task.Delay(TimeSpan.FromSeconds(4), stop); } catch (OperationCanceledException) { break; }
            }

            if (DateTimeOffset.UtcNow >= nextAlert)
            {
                nextAlert = DateTimeOffset.UtcNow + AlertInterval;
                try
                {
                    (lastUserAt, lastIncidentAt) = await CheckAlertsAsync(http, apiBase, admins, lastUserAt, lastIncidentAt, stop);
                }
                catch (OperationCanceledException) when (stop.IsCancellationRequested) { break; }
                catch (Exception e) { logger.LogWarning(e, "Telegram alert check failed"); }
            }
        }
    }

    private async Task RegisterCommandsAsync(HttpClient http, string apiBase, CancellationToken stop)
    {
        var cmds = new object[]
        {
            new { command = "menu", description = "Bảng điều khiển nhanh" },
            new { command = "status", description = "Tình trạng server & hiệu năng" },
            new { command = "online", description = "Người chơi đang online & vị trí chi tiết" },
            new { command = "where", description = "Định vị người chơi (/where tên)" },
            new { command = "players", description = "Người chơi mới đăng ký" },
            new { command = "find", description = "Tra cứu tài khoản (/find tên)" },
            new { command = "economy", description = "Tổng quan kinh tế & kim cương" },
            new { command = "doanhthu", description = "Doanh thu hôm nay, tuần, tháng" },
            new { command = "lichsu", description = "Lịch sử mua (/lichsu tên để lọc)" },
            new { command = "duyet", description = "Đơn đang chờ tiền & duyệt tay" },
            new { command = "topup", description = "Giao dịch nạp kim cương gần đây" },
            new { command = "incidents", description = "Sự cố & cuộc gọi khẩn cấp" },
            new { command = "audit", description = "Nhật ký quản trị mới nhất" },
            new { command = "say", description = "Thông báo tới toàn server (/say nội dung)" },
            new { command = "ban", description = "Khóa tài khoản (/ban username lý do)" },
            new { command = "unban", description = "Mở khóa tài khoản (/unban username)" },
            new { command = "day", description = "Qua ngày thành phố mới" },
            new { command = "help", description = "Hướng dẫn lệnh" }
        };
        try
        {
            await PostJsonAsync(http, apiBase, "setMyCommands", new { commands = cmds }, stop);
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            logger.LogWarning(e, "Could not register Telegram bot commands");
        }
    }

    private async Task HandleUpdateAsync(HttpClient http, string apiBase, HashSet<long> admins, JsonNode upd, CancellationToken stop)
    {
        if (upd["callback_query"] is { } cb)
        {
            var cbId = cb["id"]?.GetValue<string>() ?? "";
            var fromId = cb["from"]?["id"]?.GetValue<long>() ?? 0;
            var chatId = cb["message"]?["chat"]?["id"]?.GetValue<long>() ?? 0;
            var data = cb["data"]?.GetValue<string>() ?? "";
            if (!admins.Contains(fromId) || !admins.Contains(chatId))
            {
                logger.LogWarning("Ignored unauthorized Telegram callback from {FromId}/{ChatId}", fromId, chatId);
                return;
            }
            await PostJsonAsync(http, apiBase, "answerCallbackQuery", new { callback_query_id = cbId }, stop);
            var cut = data.StartsWith("cb:", StringComparison.Ordinal) ? data.IndexOf(':', 3) : -1; // cb:name or cb:name:what
            await HandleActionAsync(http, apiBase, chatId, cut < 0 ? data : data[..cut], cut < 0 ? "" : data[(cut + 1)..], stop);
            return;
        }

        if (upd["message"] is not { } msg) return;
        var userId = msg["from"]?["id"]?.GetValue<long>() ?? 0;
        var msgChatId = msg["chat"]?["id"]?.GetValue<long>() ?? 0;
        var text = (msg["text"]?.GetValue<string>() ?? "").Trim();
        if (text.Length == 0) return;

        if (!admins.Contains(userId) || !admins.Contains(msgChatId))
        {
            logger.LogWarning("Ignored unauthorized Telegram message from {FromId}/{ChatId}", userId, msgChatId);
            return;
        }

        var parts = text.Split(' ', 2, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var cmd = parts[0].Split('@')[0].ToLowerInvariant();
        var arg = parts.Length > 1 ? parts[1].Trim() : "";
        await HandleActionAsync(http, apiBase, msgChatId, cmd, arg, stop);
    }

    private async Task HandleActionAsync(HttpClient http, string apiBase, long chatId, string cmd, string arg, CancellationToken stop)
    {
        try
        {
            switch (cmd)
            {
                case "/start":
                case "/menu":
                case "cb:menu":
                    await SendAsync(http, apiBase, chatId,
                        "👑 <b>REALM Admin Bot</b>\nChọn chức năng bên dưới hoặc dùng <code>/help</code>.",
                        MenuKeyboard(), stop);
                    break;
                case "/help":
                    await SendAsync(http, apiBase, chatId, HelpText(), MenuKeyboard(), stop);
                    break;
                case "/status":
                case "cb:status":
                    await SendAsync(http, apiBase, chatId, await BuildStatusAsync(), MenuKeyboard(), stop);
                    break;
                case "/online":
                case "cb:online":
                    await SendAsync(http, apiBase, chatId, BuildOnline(), MenuKeyboard(), stop);
                    break;
                case "/where":
                    await SendAsync(http, apiBase, chatId, arg.Length == 0
                        ? "Cách dùng: <code>/where tên_nhân_vật_hoặc_username</code>"
                        : await WherePlayerAsync(arg), MenuKeyboard(), stop);
                    break;
                case "/players":
                case "cb:players":
                    await SendAsync(http, apiBase, chatId, await BuildPlayersAsync(), MenuKeyboard(), stop);
                    break;
                case "/find":
                    await SendAsync(http, apiBase, chatId, arg.Length == 0
                        ? "Cách dùng: <code>/find username_hoặc_tên_nhân_vật</code>"
                        : await FindPlayerAsync(arg), MenuKeyboard(), stop);
                    break;
                case "/economy":
                case "cb:economy":
                    await SendAsync(http, apiBase, chatId, await BuildEconomyAsync(), MenuKeyboard(), stop);
                    break;
                case "/topup":
                case "cb:topup":
                    await SendAsync(http, apiBase, chatId, await BuildTopUpsAsync(), MenuKeyboard(), stop);
                    break;
                case "/doanhthu":
                case "cb:doanhthu":
                    await SendAsync(http, apiBase, chatId, await sales.RevenueAsync(), SalesKeyboard(), stop);
                    break;
                case "/lichsu":
                case "cb:lichsu":
                    // A button carries where the page begins and whose purchases these are: 10|name.
                    var bar = cmd == "cb:lichsu" ? arg.IndexOf('|') : -1; var begin = bar > 0 && int.TryParse(arg[..bar], out var n) ? n : 0; var who = Trim(cmd == "cb:lichsu" ? arg[(bar + 1)..] : arg, 24).TrimEnd('…');
                    var (page, more) = await sales.HistoryAsync(begin, who);
                    await SendAsync(http, apiBase, chatId, page, HistoryKeyboard(begin, who, more), stop);
                    break;
                case "/duyet" when arg.Length > 0:
                case "cb:duyetok":
                    if (await topUps.ConfirmAsync(arg) is { } wrong) { await SendAsync(http, apiBase, chatId, $"⚠️ {Esc(wrong)}", SalesKeyboard(), stop); break; }
                    // What was delivered comes from the same place as for a transfer the bank reports.
                    await WriteBotAuditAsync("topup.confirm", "gem_order", arg.Trim().ToUpperInvariant(), "Telegram admin saw the money");
                    break;
                case "/duyet":
                case "cb:choduyet":
                    var waiting = await topUps.WaitingAsync();
                    await SendAsync(http, apiBase, chatId, waiting.Length == 0 ? "💎 Không có đơn nào đang chờ." : "💎 <b>Đơn đang chờ tiền</b>\nChỉ bấm khi đã thấy đúng số tiền và mã đơn trong tài khoản.\n" + string.Join("\n", waiting.Select(r => $"• <code>{r.Code}</code> · {Fmt(r.Price)}đ · {Esc(r.Name)} · {r.At.AddHours(7):dd/MM HH:mm}")),
                        new { inline_keyboard = waiting.Take(8).Select(r => new[] { Btn($"✅ {Fmt(r.Price)}đ · {r.Name}", "cb:duyet:" + r.Code) }).Append([Btn("📈 Doanh thu", "cb:doanhthu"), Btn("☰ Menu", "cb:menu")]).ToArray() }, stop);
                    break;
                case "cb:duyet":
                    await SendAsync(http, apiBase, chatId, $"Đã thấy tiền của đơn <code>{Esc(arg)}</code> trong tài khoản chưa? Bấm xác nhận là giao hàng ngay, không rút lại được.", new { inline_keyboard = new[] { new[] { Btn("✅ Đã thấy tiền, giao hàng", "cb:duyetok:" + arg), Btn("✖ Chưa", "cb:choduyet") } } }, stop);
                    break;
                case "/incidents":
                case "cb:incidents":
                    await SendAsync(http, apiBase, chatId, await BuildIncidentsAsync(), MenuKeyboard(), stop);
                    break;
                case "/audit":
                case "cb:audit":
                    await SendAsync(http, apiBase, chatId, await BuildAuditAsync(), MenuKeyboard(), stop);
                    break;
                case "/say":
                    await SendAsync(http, apiBase, chatId, BroadcastGameNotice(arg), MenuKeyboard(), stop);
                    break;
                case "/ban":
                    await SendAsync(http, apiBase, chatId, await SetBanStatusAsync(arg, true), MenuKeyboard(), stop);
                    break;
                case "/unban":
                    await SendAsync(http, apiBase, chatId, await SetBanStatusAsync(arg, false), MenuKeyboard(), stop);
                    break;
                case "/day":
                case "cb:day_ask":
                    await SendAsync(http, apiBase, chatId,
                        $"⏭ Bạn chắc chắn muốn chuyển <b>Ngày {city.Day}</b> sang <b>Ngày {city.Day + 1}</b>?",
                        ConfirmDayKeyboard(), stop);
                    break;
                case "cb:day_confirm":
                    var before = city.Day;
                    await office.PassDayAsync();
                    await WriteBotAuditAsync("simulation.advance_day", "city", "day", $"Telegram admin advance day {before}->{city.Day}");
                    await SendAsync(http, apiBase, chatId,
                        $"✅ Đã chuyển thành phố từ <b>Ngày {before}</b> sang <b>Ngày {city.Day}</b> (dân số: {Fmt(city.Population)}).",
                        MenuKeyboard(), stop);
                    break;
                default:
                    await SendAsync(http, apiBase, chatId, "Không rõ lệnh. Gõ <code>/menu</code> hoặc <code>/help</code>.", MenuKeyboard(), stop);
                    break;
            }
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            logger.LogError(e, "Telegram command {Cmd} failed", cmd);
            await SendAsync(http, apiBase, chatId, $"⚠️ Lỗi xử lý <code>{Esc(cmd)}</code>: {Esc(e.Message)}", MenuKeyboard(), stop);
        }
    }

    private async Task<string> BuildStatusAsync()
    {
        var now = DateTimeOffset.UtcNow;
        var minute = (int)CityClock.Minute(now);
        var clock = $"{minute / 60:00}:{minute % 60:00}";
        var (usual, worst) = world.Load;
        var fest = festivals.Now?.Title;
        await using var db = await source.OpenConnectionAsync();
        var migrations = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM database_migrations");
        var totalUsers = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM users WHERE status <> 'deleted'");
        var unbalanced = await db.ExecuteScalarAsync<int>("""
            SELECT count(*)::int FROM (
              SELECT transaction_id FROM ledger_entries GROUP BY transaction_id HAVING sum(amount) <> 0
            ) bad
            """);
        var negWallets = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM ledger_accounts WHERE kind IN ('wallet','bank','treasury') AND balance < 0");
        var health = unbalanced == 0 && negWallets == 0 ? "✅ Sổ cái cân bằng" : $"🚨 Lỗi sổ cái ({unbalanced} lệch / {negWallets} âm)";
        var sb = new StringBuilder();
        sb.AppendLine("📊 <b>Tình trạng REALM</b>");
        sb.AppendLine($"• Online: <b>{world.Online}</b> người chơi");
        sb.AppendLine($"• Tài khoản: <b>{Fmt(totalUsers)}</b>");
        sb.AppendLine($"• NPC: {world.Residents.Outdoors.Count()}/{world.Residents.All.Count} ngoài trời");
        sb.AppendLine($"• Xe: {garage.Traffic.Vehicles.Count} traffic / {garage.Cars.Count} xe người chơi");
        sb.AppendLine($"• Thời gian game: Ngày <b>{city.Day}</b> · {clock} · {Esc(garage.Weather.Kind)}");
        if (!string.IsNullOrEmpty(fest)) sb.AppendLine($"• Sự kiện: {Esc(fest)}");
        sb.AppendLine($"• Tick: {usual:0.0} ms (đỉnh {worst:0.0} ms)");
        sb.AppendLine($"• RAM: <b>{Environment.WorkingSet / 1048576} MB</b> · Migrations: {migrations}");
        sb.AppendLine($"• {health}");
        return sb.ToString();
    }

    private string BuildOnline()
    {
        var list = world.Players.ToArray();
        if (list.Length == 0) return "👥 Hiện không có người chơi nào online.";
        var sb = new StringBuilder();
        sb.AppendLine($"👥 <b>Đang online ({list.Length})</b>");
        foreach (var c in list.Take(30))
        {
            var loc = DescribeClientLocation(c);
            var act = DescribeActivity(c);
            sb.AppendLine($"• <b>{Esc(c.Actor.Name)}</b> · <i>{act}</i>\n  📍 {Esc(loc)}");
        }
        if (list.Length > 30) sb.AppendLine($"… và {list.Length - 30} người khác.");
        sb.AppendLine("\n<i>Dùng <code>/where tên</code> để xem chi tiết từng người.</i>");
        return sb.ToString();
    }

    private async Task<string> WherePlayerAsync(string query)
    {
        var q = query.Trim();
        await using var db = await source.OpenConnectionAsync();
        var rows = (await db.QueryAsync<WhereRow>("""
            SELECT c.id, u.username::text AS username, c.name::text AS name,
              c.last_x::float8 AS last_x, c.last_z::float8 AS last_z, s.last_login_at AS last_seen_at
            FROM characters c
            JOIN users u ON u.id = c.user_id
            LEFT JOIN account_security s ON s.user_id = u.id
            WHERE c.deleted_at IS NULL
              AND (c.name::text ILIKE @filter OR u.username::text ILIKE @filter OR u.email::text ILIKE @filter)
            ORDER BY c.name
            LIMIT 8
            """, new { filter = $"%{q}%" })).ToArray();

        if (rows.Length == 0)
            return $"🔍 Không tìm thấy người chơi nào khớp <code>{Esc(q)}</code>.";

        var sb = new StringBuilder();
        sb.AppendLine($"📍 <b>Định vị: {Esc(q)}</b>");
        foreach (var r in rows)
        {
            if (world.Playing(r.Id) is { } live)
            {
                var (ox, oz) = live.Actor.Space == 0 ? (live.Actor.X, live.Actor.Z) : (live.DoorX, live.DoorZ);
                sb.AppendLine($"\n🟢 <b>{Esc(r.Name)}</b> (<code>{Esc(r.Username)}</code>) — <b>ĐANG ONLINE</b>");
                sb.AppendLine($"• Trạng thái: {DescribeActivity(live)}");
                sb.AppendLine($"• Vị trí: <b>{Esc(DescribeClientLocation(live))}</b>");
                sb.AppendLine($"• Tọa độ TP: <code>X={ox:0.0}, Z={oz:0.0}</code>");
            }
            else
            {
                var seen = r.LastSeenAt is { } t ? t.ToString("dd/MM/yyyy HH:mm", CultureInfo.InvariantCulture) : "chưa rõ";
                sb.AppendLine($"\n⚪ <b>{Esc(r.Name)}</b> (<code>{Esc(r.Username)}</code>) — Offline");
                sb.AppendLine($"• Vị trí cuối: {Esc(DescribeOutdoor(r.LastX, r.LastZ))}");
                sb.AppendLine($"• Tọa độ TP: <code>X={r.LastX:0.0}, Z={r.LastZ:0.0}</code>");
                sb.AppendLine($"• Đăng nhập cuối: {seen}");
            }
        }
        return sb.ToString();
    }

    private string DescribeClientLocation(Client c)
    {
        if (c.Actor.Space == 0) return DescribeOutdoor(c.Actor.X, c.Actor.Z);
        var lotIdx = Activities.LotOf(c.Actor.Space);
        var suite = Activities.SuiteOf(c.Actor.Space);
        var floor = suite > 0 ? Suites.Split(suite).Floor : (c.Actor.Space - 1) / 10_000;
        var hasLot = lotIdx >= 0 && lotIdx < map.Lots.Count;
        var lot = hasLot ? map.Lots[lotIdx] : null;
        var ward = lot is not null && lot.Ward >= 0 && lot.Ward < map.Wards.Count ? map.Wards[lot.Ward].Name : "";
        var title = c.Room?.Name;
        if (string.IsNullOrWhiteSpace(title) && lot is not null)
            title = lot.Name ?? $"{lot.Number} {lot.Street}";
        var parts = new List<string>();
        if (!string.IsNullOrWhiteSpace(title)) parts.Add($"Trong {title}");
        else parts.Add("Trong nhà");
        if (suite > 0) parts.Add($"Phòng/Căn {suite:0000}");
        else if (floor > 0) parts.Add($"Tầng {floor + 1}");
        if (lot is not null)
        {
            var addr = $"{lot.Number} {lot.Street}".Trim();
            if (addr.Length > 0 && (title is null || !title.Contains(addr, StringComparison.OrdinalIgnoreCase)))
                parts.Add(addr);
        }
        if (ward.Length > 0) parts.Add(ward);
        return string.Join(" · ", parts);
    }

    private string DescribeOutdoor(double x, double z)
    {
        string? landmark = null;
        if (FarmGround.Holds(x, z)) landmark = "Khu Nông trại Làng Nam Sông";
        else if (RacingGround.Holds(x, z)) landmark = "Trường đua Racing World";
        else if (map.Park is { } park && x >= park.Bounds.X0 && x <= park.Bounds.X1 && z >= park.Bounds.Z0 && z <= park.Bounds.Z1)
            landmark = park.Name;
        else if (map.Piers.FirstOrDefault(p => p.Decks.Any(d => x >= d.X0 - 2.5 && x <= d.X1 + 2.5 && z >= d.Z0 - 2.5 && z <= d.Z1 + 2.5)) is { } pier)
            landmark = pier.Name;
        else if (z > map.Sea.Middle(x) - map.Sea.Half - 12)
            landmark = "Bãi biển Nova";

        var onLot = map.Lots.FirstOrDefault(l => x >= l.Bounds.X0 && x <= l.Bounds.X1 && z >= l.Bounds.Z0 && z <= l.Bounds.Z1);
        var road = NearestRoad(x, z);
        var ward = map.Wards.FirstOrDefault(w => x >= w.Bounds.X0 && x <= w.Bounds.X1 && z >= w.Bounds.Z0 && z <= w.Bounds.Z1)?.Name
                   ?? map.Wards.OrderBy(w => RectDist(w.Bounds, x, z)).FirstOrDefault()?.Name ?? "";

        var parts = new List<string>();
        if (landmark is not null) parts.Add(landmark);
        else if (onLot is not null)
        {
            var label = onLot.Name is { Length: > 0 } n ? $"Trước {n}" : onLot.Building?.Style == "cottage" ? $"Sân nhà số {onLot.Number}" : $"Lô đất {onLot.Number}";
            parts.Add($"{label} {onLot.Street}".Trim());
        }
        else if (road is not null) parts.Add($"Đường {road}");
        if (ward.Length > 0 && landmark is null) parts.Add(ward);
        else if (ward.Length > 0 && road is not null && !landmark!.Contains("Nông trại") && !landmark.Contains("Trường đua"))
            parts.Add(road);
        parts.Add($"({x:0}, {z:0})");
        return string.Join(" · ", parts);
    }

    private string? NearestRoad(double x, double z)
    {
        string? best = null;
        var bestDist = double.MaxValue;
        foreach (var r in map.Roads)
        {
            double dx = r.X1 - r.X0, dz = r.Z1 - r.Z0;
            double len2 = dx * dx + dz * dz;
            double t = len2 < 1e-9 ? 0 : Math.Clamp(((x - r.X0) * dx + (z - r.Z0) * dz) / len2, 0, 1);
            double d = Math.Sqrt(Math.Pow(x - (r.X0 + t * dx), 2) + Math.Pow(z - (r.Z0 + t * dz), 2));
            if (d < bestDist) { bestDist = d; best = r.Name; }
        }
        return bestDist <= 120 ? best : null;
    }

    private static double RectDist(Rect b, double x, double z)
    {
        var dx = Math.Max(0, Math.Max(b.X0 - x, x - b.X1));
        var dz = Math.Max(0, Math.Max(b.Z0 - z, z - b.Z1));
        return Math.Sqrt(dx * dx + dz * dz);
    }

    private static string DescribeActivity(Client c)
    {
        if (c.Race is not null) return "đang đua xe";
        if (c.Car is not null) return "đang lái ô tô";
        if (c.Bike is not null) return "đang đi xe đạp/máy";
        if (c.Shift is not null) return "đang làm ca";
        if (c.Actor.Space > 0) return "trong nhà";
        return "ngoài trời";
    }

    private async Task<string> BuildPlayersAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var total = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM users WHERE status <> 'deleted'");
        var banned = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM users WHERE status = 'banned'");
        var rows = (await db.QueryAsync<UserRow>("""
            SELECT u.id, u.username::text AS username, u.email::text AS email, u.status,
              p.display_name AS display_name, u.created_at, s.last_login_at,
              coalesce(gw.balance, 0)::int AS gems,
              (SELECT count(*)::int FROM characters c WHERE c.user_id = u.id AND c.deleted_at IS NULL) AS character_count,
              coalesce((SELECT string_agg(ur.role_code, ', ' ORDER BY ur.role_code) FROM user_roles ur WHERE ur.user_id = u.id), '') AS roles_text
            FROM users u
            JOIN player_profiles p ON p.user_id = u.id
            LEFT JOIN account_security s ON s.user_id = u.id
            LEFT JOIN gem_wallets gw ON gw.user_id = u.id
            ORDER BY u.created_at DESC LIMIT 10
            """)).ToArray();

        var sb = new StringBuilder();
        sb.AppendLine($"👤 <b>Người chơi</b> (tổng {Fmt(total)}, khóa {banned})");
        foreach (var r in rows)
        {
            var badge = r.Status == "active" ? "🟢" : r.Status == "banned" ? "⛔" : "🟡";
            sb.AppendLine($"{badge} <b>{Esc(r.Username)}</b> · {r.CharacterCount} NV · {Fmt(r.Gems)}💎 · {r.CreatedAt:dd/MM HH:mm}");
        }
        return sb.ToString();
    }

    private async Task<string> FindPlayerAsync(string query)
    {
        var filter = $"%{query.Trim()}%";
        await using var db = await source.OpenConnectionAsync();
        var u = await db.QueryFirstOrDefaultAsync<UserRow>("""
            SELECT u.id, u.username::text AS username, u.email::text AS email, u.status,
              p.display_name AS display_name, u.created_at, s.last_login_at,
              coalesce(gw.balance, 0)::int AS gems,
              (SELECT count(*)::int FROM characters c WHERE c.user_id = u.id AND c.deleted_at IS NULL) AS character_count,
              coalesce((SELECT string_agg(ur.role_code, ', ' ORDER BY ur.role_code) FROM user_roles ur WHERE ur.user_id = u.id), '') AS roles_text
            FROM users u
            JOIN player_profiles p ON p.user_id = u.id
            LEFT JOIN account_security s ON s.user_id = u.id
            LEFT JOIN gem_wallets gw ON gw.user_id = u.id
            WHERE u.username::text ILIKE @filter
               OR u.email::text ILIKE @filter
               OR EXISTS (SELECT 1 FROM characters c WHERE c.user_id = u.id AND c.deleted_at IS NULL AND c.name::text ILIKE @filter)
            ORDER BY u.created_at DESC LIMIT 1
            """, new { filter });
        if (u is null) return $"🔍 Không tìm thấy tài khoản nào khớp <code>{Esc(query)}</code>.";

        var chars = (await db.QueryAsync<CharRow>("""
            SELECT c.id, c.name::text AS name, c.age::int AS age, coalesce(la.balance, 0) AS cash_cents,
              c.last_x::float8 AS last_x, c.last_z::float8 AS last_z,
              (SELECT count(*)::int FROM parcel_ownership po WHERE po.character_id = c.id AND po.released_at IS NULL) AS parcel_count
            FROM characters c
            LEFT JOIN wallets w ON w.character_id = c.id
            LEFT JOIN ledger_accounts la ON la.id = w.ledger_account_id
            WHERE c.user_id = @Id AND c.deleted_at IS NULL ORDER BY c.created_at
            """, new { u.Id })).ToArray();

        var sb = new StringBuilder();
        sb.AppendLine($"🔎 <b>{Esc(u.Username)}</b> ({Esc(u.Status)})");
        sb.AppendLine($"• Tên hiển thị: {Esc(u.DisplayName)}");
        sb.AppendLine($"• Email: <code>{Esc(u.Email)}</code>");
        sb.AppendLine($"• Vai trò: {(u.RolesText.Length > 0 ? Esc(u.RolesText) : "player")}");
        sb.AppendLine($"• Kim cương: <b>{Fmt(u.Gems)}</b> 💎");
        sb.AppendLine($"• Đăng nhập cuối: {(u.LastLoginAt is { } at ? at.ToString("dd/MM/yyyy HH:mm", CultureInfo.InvariantCulture) : "chưa có")}");
        if (chars.Length > 0)
        {
            sb.AppendLine("• Nhân vật:");
            foreach (var c in chars)
            {
                var live = world.Playing(c.Id);
                var where = live is not null
                    ? $"🟢 {DescribeClientLocation(live)} ({DescribeActivity(live)})"
                    : $"⚪ Offline · cuối ở {DescribeOutdoor(c.LastX, c.LastZ)}";
                sb.AppendLine($"  – <b>{Esc(c.Name)}</b> ({c.Age}t) · {Rc(c.CashCents)} · {c.ParcelCount} lô đất\n    📍 {Esc(where)}");
            }
        }
        return sb.ToString();
    }

    private async Task<string> BuildEconomyAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var treasury = await db.ExecuteScalarAsync<long>("SELECT coalesce(balance, 0)::bigint FROM ledger_accounts WHERE code = 'CITY_TREASURY'");
        var (issued, cap) = await db.QuerySingleAsync<(long, long)>("SELECT issued_cents, cap_cents FROM money_supply");
        var playerCash = await db.ExecuteScalarAsync<long>("SELECT coalesce(sum(balance), 0)::bigint FROM ledger_accounts WHERE kind = 'wallet'");
        var bankTotal = await db.ExecuteScalarAsync<long>("SELECT coalesce(sum(balance), 0)::bigint FROM ledger_accounts WHERE kind = 'bank'");
        var totalGems = await db.ExecuteScalarAsync<long>("SELECT coalesce(sum(balance), 0)::bigint FROM gem_wallets");
        var activeBiz = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM businesses WHERE status = 'active'");
        var loanSum = await db.ExecuteScalarAsync<long>("SELECT coalesce(sum(outstanding), 0)::bigint FROM loans WHERE status = 'active'");

        var sb = new StringBuilder();
        sb.AppendLine("💰 <b>Kinh tế REALM</b>");
        sb.AppendLine($"• Ngân sách TP: <b>{Rc(treasury)}</b>");
        sb.AppendLine($"• Cung tiền: {Rc(issued)} / {Rc(cap)}");
        sb.AppendLine($"• Tiền mặt người chơi: {Rc(playerCash)}");
        sb.AppendLine($"• Tiền gửi ngân hàng: {Rc(bankTotal)}");
        sb.AppendLine($"• Tổng dư nợ vay: {Rc(loanSum)}");
        sb.AppendLine($"• Tổng kim cương: <b>{Fmt(totalGems)}</b> 💎");
        sb.AppendLine($"• Doanh nghiệp hoạt động: {activeBiz}");
        return sb.ToString();
    }

    /// <summary>What one transfer paid for, or why it paid for nothing.</summary>
    private async Task<string> ReceiptTextAsync(Realm.Api.Diamonds.Receipt r)
    {
        var who = "";
        if (r.UserId is { } id) { await using var db = await source.OpenConnectionAsync(); who = await db.ExecuteScalarAsync<string?>("SELECT username::text FROM users WHERE id = @id", new { id }) ?? ""; }
        var what = r.Code is null ? "" : $"\n• {Esc(SalesReport.NameOf(r.Pack, r.Gems))} · {Esc(who)}\n• Mã: <code>{r.Code}</code>";
        return r.Outcome switch
        {
            "paid" => $"💰 <b>+{Fmt(r.Amount)}đ</b>{what}\n✅ Đã giao hàng ({(r.ByHand ? "duyệt tay" : "tự động")})",
            "too_little" => $"⚠️ <b>Chuyển thiếu: {Fmt(r.Amount)}đ</b>{what}\nChưa giao hàng. Hãy liên hệ người mua.",
            "already_paid" => $"⚠️ <b>Chuyển lại đơn đã trả: {Fmt(r.Amount)}đ</b>{what}\nNếu bạn vừa duyệt tay đơn này thì đây là cùng một khoản tiền. Nếu không, hãy hoàn lại.",
            _ => $"ℹ️ <b>{Fmt(r.Amount)}đ</b> vào tài khoản, không khớp đơn nào.\n• ND: <code>{Esc(Trim(r.Content, 80))}</code>"
        };
    }

    private async Task<string> BuildTopUpsAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var rows = (await db.QueryAsync<PaymentRow>("""
            SELECT provider_id, order_code, amount_vnd, outcome, content, received_at
            FROM gem_payments ORDER BY received_at DESC LIMIT 10
            """)).ToArray();
        if (rows.Length == 0) return "💎 Chưa có giao dịch chuyển khoản nạp kim cương nào.";
        var sb = new StringBuilder();
        sb.AppendLine("💎 <b>10 giao dịch nạp gần nhất</b>");
        foreach (var p in rows)
        {
            var icon = p.Outcome == "paid" ? "✅" : "⚠️";
            sb.AppendLine($"{icon} <code>{Esc(p.OrderCode ?? "no_order")}</code> · {Fmt(p.AmountVnd)}đ · {Esc(p.Outcome)} · {p.ReceivedAt:dd/MM HH:mm}");
        }
        return sb.ToString();
    }

    private async Task<string> BuildIncidentsAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var openCalls = await db.ExecuteScalarAsync<int>("SELECT count(*)::int FROM emergency_calls WHERE status NOT IN ('closed','false_alarm')");
        var rows = (await db.QueryAsync<IncidentRow>("""
            SELECT id, kind, severity::int AS severity, status, created_at
            FROM public_incidents WHERE status <> 'resolved' ORDER BY created_at DESC LIMIT 10
            """)).ToArray();
        var sb = new StringBuilder();
        sb.AppendLine($"🚨 <b>An ninh & sự cố</b> (cuộc gọi mở: {openCalls})");
        if (rows.Length == 0) sb.AppendLine("• Không có sự cố công cộng đang mở.");
        else foreach (var r in rows) sb.AppendLine($"• [{r.Severity}] <b>{Esc(r.Kind)}</b> ({Esc(r.Status)}) · {r.CreatedAt:dd/MM HH:mm}");
        return sb.ToString();
    }

    private async Task<string> BuildAuditAsync()
    {
        await using var db = await source.OpenConnectionAsync();
        var rows = (await db.QueryAsync<AuditRow>("""
            SELECT a.id, a.action, a.entity_type, a.entity_id, u.username::text AS actor, a.created_at
            FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
            ORDER BY a.id DESC LIMIT 10
            """)).ToArray();
        var sb = new StringBuilder();
        sb.AppendLine("📜 <b>10 nhật ký mới nhất</b>");
        foreach (var r in rows)
            sb.AppendLine($"• <code>{Esc(r.Action)}</code> · {Esc(r.Actor ?? "system")} · {r.CreatedAt:dd/MM HH:mm}");
        return sb.ToString();
    }

    private string BroadcastGameNotice(string message)
    {
        var text = message.Trim();
        if (text.Length == 0) return "Cách dùng: <code>/say Nội dung thông báo</code>";
        if (text.Length > 240) text = text[..240];
        var packet = WorldServer.Pack(new { t = "notice", text = $"[Admin] {text}" });
        var count = 0;
        foreach (var c in world.Players) { c.Send(packet); count++; }
        return $"📣 Đã gửi thông báo tới <b>{count}</b> người chơi đang online:\n“{Esc(text)}”";
    }

    private async Task<string> SetBanStatusAsync(string arg, bool ban)
    {
        if (arg.Length == 0)
            return ban ? "Cách dùng: <code>/ban username lý do khóa</code>" : "Cách dùng: <code>/unban username</code>";
        var split = arg.Split(' ', 2, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var username = split[0];
        var rawReason = split.Length > 1 ? split[1] : (ban ? "Khóa từ Telegram Admin" : "Mở khóa từ Telegram Admin");
        var reason = rawReason.Length < 10 ? rawReason + " (Telegram)" : rawReason;
        if (reason.Length > 280) reason = reason[..280];

        await using var db = await source.OpenConnectionAsync();
        await using var tx = await db.BeginTransactionAsync();
        var target = await db.QuerySingleOrDefaultAsync<TargetUser>(
            "SELECT id, status FROM users WHERE lower(username::text) = lower(@username) FOR UPDATE", new { username });
        if (target is null) return $"🔍 Không tìm thấy tài khoản <code>{Esc(username)}</code>.";
        if (target.Status == "deleted") return "⚠️ Tài khoản này đã bị xóa.";

        var next = ban ? "banned" : "active";
        await db.ExecuteAsync("UPDATE users SET status = @next, updated_at = now() WHERE id = @Id", new { next, target.Id });
        if (ban)
        {
            await db.ExecuteAsync(
                "UPDATE user_sessions SET revoked_at = now(), revoke_reason = 'telegram_admin_ban' WHERE user_id = @Id AND revoked_at IS NULL",
                new { target.Id });
            foreach (var c in world.Players.Where(p => p.UserId == target.Id).ToArray())
            {
                c.Send(new { t = "notice", text = "Tài khoản của bạn đã bị khóa bởi quản trị viên." });
                if (c.Socket.State == System.Net.WebSockets.WebSocketState.Open)
                {
                    try { _ = c.Socket.CloseOutputAsync(System.Net.WebSockets.WebSocketCloseStatus.PolicyViolation, "Banned", CancellationToken.None); } catch { }
                }
            }
        }
        await WriteBotAuditAsync(db, "player.status", "user", target.Id.ToString(), reason, new { status = target.Status }, new { status = next });
        await tx.CommitAsync();
        return ban
            ? $"⛔ Đã khóa tài khoản <b>{Esc(username)}</b> và thu hồi mọi phiên đăng nhập.\nLý do: {Esc(reason)}"
            : $"✅ Đã mở khóa tài khoản <b>{Esc(username)}</b>.";
    }

    private async Task WriteBotAuditAsync(string action, string targetType, string targetId, string reason)
    {
        await using var db = await source.OpenConnectionAsync();
        await WriteBotAuditAsync(db, action, targetType, targetId, reason, null, null);
    }

    private static async Task WriteBotAuditAsync(NpgsqlConnection db, string action, string targetType, string targetId, string reason, object? before, object? after)
    {
        var adminId = await db.ExecuteScalarAsync<Guid?>("SELECT user_id FROM user_roles WHERE role_code IN ('super_admin','admin') ORDER BY role_code DESC LIMIT 1");
        if (adminId is { } aid)
        {
            await db.ExecuteAsync(
                "INSERT INTO admin_actions(admin_user_id, action, target_type, target_id, reason) VALUES (@aid, @action, @targetType, @targetId, @reason)",
                new { aid, action, targetType, targetId, reason });
        }
        var payload = JsonSerializer.Serialize(new { module = "telegram", severity = "warning", outcome = "success", reason, before, after });
        await db.ExecuteAsync(
            "INSERT INTO audit_logs(actor_user_id, action, entity_type, entity_id, data) VALUES (@adminId, @action, @targetType, @targetId, @payload::jsonb)",
            new { adminId, action, targetType, targetId, payload });
    }

    private async Task<(DateTime UserAt, DateTime IncidentAt)> SeedWatchCursorsAsync(CancellationToken stop)
    {
        try
        {
            await using var db = await source.OpenConnectionAsync(stop);
            var usr = await db.ExecuteScalarAsync<DateTime>("SELECT coalesce(max(created_at), now()) FROM users");
            var inc = await db.ExecuteScalarAsync<DateTime>("SELECT coalesce(max(created_at), now()) FROM public_incidents");
            return (usr, inc);
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            logger.LogWarning(e, "Telegram alert cursor seed failed; defaulting to now");
            return (DateTime.UtcNow, DateTime.UtcNow);
        }
    }

    private async Task<(DateTime UserAt, DateTime IncidentAt)> CheckAlertsAsync(
        HttpClient http, string apiBase, HashSet<long> admins,
        DateTime lastUser, DateTime lastInc, CancellationToken stop)
    {
        await using var db = await source.OpenConnectionAsync(stop);

        var users = (await db.QueryAsync<NewUserAlert>("""
            SELECT u.username::text AS username, p.display_name AS display_name, u.created_at
            FROM users u JOIN player_profiles p ON p.user_id = u.id
            WHERE u.created_at > @lastUser ORDER BY u.created_at ASC LIMIT 20
            """, new { lastUser })).ToArray();
        if (users.Length > 0)
        {
            lastUser = users[^1].CreatedAt;
            if (users.Length == 1)
                await BroadcastAdminsAsync(http, apiBase, admins, $"🆕 Người chơi mới: <b>{Esc(users[0].Username)}</b> ({Esc(users[0].DisplayName)})", null, stop);
            else
                await BroadcastAdminsAsync(http, apiBase, admins, $"🆕 <b>{users.Length}</b> người chơi mới vừa đăng ký: {string.Join(", ", users.Take(8).Select(u => Esc(u.Username)))}", null, stop);
        }

        var incs = (await db.QueryAsync<IncidentRow>("""
            SELECT id, kind, severity::int AS severity, status, created_at
            FROM public_incidents WHERE created_at > @lastInc ORDER BY created_at ASC LIMIT 10
            """, new { lastInc })).ToArray();
        foreach (var i in incs)
        {
            if (i.CreatedAt > lastInc) lastInc = i.CreatedAt;
            await BroadcastAdminsAsync(http, apiBase, admins, $"🚨 Sự cố mới [{i.Severity}]: <b>{Esc(i.Kind)}</b>", null, stop);
        }

        return (lastUser, lastInc);
    }

    private static object MenuKeyboard() => new
    {
        inline_keyboard = new[]
        {
            new[] { Btn("📊 Tình trạng", "cb:status"), Btn("👥 Online", "cb:online") },
            new[] { Btn("📈 Doanh thu", "cb:doanhthu"), Btn("🧾 Lịch sử mua", "cb:lichsu") },
            new[] { Btn("⏳ Chờ duyệt", "cb:choduyet"), Btn("💎 Chuyển khoản", "cb:topup") },
            new[] { Btn("💰 Kinh tế", "cb:economy") },
            new[] { Btn("👤 Người chơi", "cb:players"), Btn("🚨 Sự cố", "cb:incidents") },
            new[] { Btn("📜 Nhật ký", "cb:audit"), Btn("⏭ Qua ngày", "cb:day_ask") }
        }
    };

    private static object SalesKeyboard() => new { inline_keyboard = new[] { new[] { Btn("📈 Doanh thu", "cb:doanhthu"), Btn("🧾 Lịch sử mua", "cb:lichsu") }, new[] { Btn("⏳ Chờ duyệt", "cb:choduyet"), Btn("☰ Menu", "cb:menu") } } };
    private static object HistoryKeyboard(int from, string who, bool more)
    {
        // Telegram takes 64 bytes at most for one button.
        string To(int at) { var tail = who; while (Encoding.UTF8.GetByteCount($"cb:lichsu:{at}|{tail}") > 64) tail = tail[..^1]; return $"cb:lichsu:{at}|{tail}"; }
        var turn = new List<object>(); if (from > 0) turn.Add(Btn("◀ Mới hơn", To(Math.Max(0, from - SalesReport.Page)))); if (more) turn.Add(Btn("Cũ hơn ▶", To(from + SalesReport.Page)));
        object[] last = [Btn("📈 Doanh thu", "cb:doanhthu"), Btn("☰ Menu", "cb:menu")]; return new { inline_keyboard = turn.Count > 0 ? new[] { turn.ToArray(), last } : [last] };
    }

    private static object ConfirmDayKeyboard() => new
    {
        inline_keyboard = new[]
        {
            new[] { Btn("✅ Xác nhận qua ngày", "cb:day_confirm"), Btn("✖ Hủy", "cb:menu") }
        }
    };

    private static object Btn(string text, string data) => new { text, callback_data = data };

    private static string HelpText() =>
        "<b>Danh sách lệnh REALM Admin</b>\n"
        + "• <code>/menu</code> — Bảng nút điều khiển\n"
        + "• <code>/status</code> — Online, NPC, RAM, tick, sổ cái\n"
        + "• <code>/online</code> — Người chơi đang online & vị trí chi tiết\n"
        + "• <code>/where &lt;tên&gt;</code> — Định vị nhanh người chơi (online/offline)\n"
        + "• <code>/players</code> — 10 tài khoản mới nhất\n"
        + "• <code>/find &lt;tên&gt;</code> — Tra cứu tài khoản, nhân vật & vị trí\n"
        + "• <code>/economy</code> — Ngân sách, cung tiền, kim cương\n"
        + "• <code>/doanhthu</code> — Doanh thu ngày, tuần, tháng, gói bán chạy\n"
        + "• <code>/lichsu [tên]</code> — Ai mua gì, lúc nào\n"
        + "• <code>/duyet [mã]</code> — Đơn chờ tiền, duyệt tay\n"
        + "• <code>/topup</code> — 10 lần chuyển khoản gần nhất, kể cả lỗi\n"
        + "• <code>/incidents</code> — Sự cố & cuộc gọi khẩn cấp\n"
        + "• <code>/audit</code> — 10 nhật ký quản trị gần nhất\n"
        + "• <code>/say &lt;nội dung&gt;</code> — Gửi thông báo toàn server\n"
        + "• <code>/ban &lt;username&gt; [lý do]</code> — Khóa & đăng xuất ngay\n"
        + "• <code>/unban &lt;username&gt;</code> — Mở khóa tài khoản\n"
        + "• <code>/day</code> — Chuyển ngày thành phố mới\n\n"
        + "<i>Bot báo ngay khi có tiền vào, và báo người chơi mới, sự cố mới và khi server khởi động.</i>";

    private async Task BroadcastAdminsAsync(HttpClient http, string apiBase, HashSet<long> admins, string html, object? replyMarkup, CancellationToken stop)
    {
        foreach (var id in admins) await SendAsync(http, apiBase, id, html, replyMarkup, stop);
    }

    private async Task SendAsync(HttpClient http, string apiBase, long chatId, string html, object? replyMarkup, CancellationToken stop)
    {
        var payload = replyMarkup is null
            ? (object)new { chat_id = chatId, text = html, parse_mode = "HTML", disable_web_page_preview = true }
            : new { chat_id = chatId, text = html, parse_mode = "HTML", disable_web_page_preview = true, reply_markup = replyMarkup };
        await PostJsonAsync(http, apiBase, "sendMessage", payload, stop);
    }

    private async Task PostJsonAsync(HttpClient http, string apiBase, string method, object body, CancellationToken stop)
    {
        using var content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
        using var resp = await http.PostAsync(apiBase + method, content, stop);
        if (!resp.IsSuccessStatusCode)
            logger.LogWarning("Telegram {Method} returned {Status}", method, (int)resp.StatusCode);
    }

    private static string? FirstNonEmpty(string? a, string? b) =>
        !string.IsNullOrWhiteSpace(a) ? a.Trim() : !string.IsNullOrWhiteSpace(b) ? b.Trim() : null;

    private static HashSet<long> ParseAdminIds(string? raw)
    {
        var set = new HashSet<long>();
        if (string.IsNullOrWhiteSpace(raw)) return set;
        foreach (var part in raw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            if (long.TryParse(part, NumberStyles.Integer, CultureInfo.InvariantCulture, out var id)) set.Add(id);
        return set;
    }

    private static string Fmt(long n) => n.ToString("#,0", Viet);
    private static string Rc(long cents) => $"{(cents / 100.0).ToString("#,0.##", Viet)} RC";
    private static string Esc(string s) => s.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;");
    private static string Trim(string s, int max) => s.Length <= max ? s : s[..max] + "…";
}
