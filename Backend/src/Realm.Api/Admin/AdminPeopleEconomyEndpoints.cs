using Dapper;
using Npgsql;
using Realm.Api.City;
using Realm.Api.Common;
using Realm.Api.Realtime;
using Realm.Api.World;

namespace Realm.Api.Admin;

public sealed record TaxUpdateRequest(int RateBps, string? Reason);
public sealed record BusinessStatusRequest(string? Status, string? Reason);
public sealed record TreasuryAdjustRequest(long AmountCents, string? Reason);

public static class AdminPeopleEconomyEndpoints
{
    public static void MapAdminPeopleEconomy(this RouteGroupBuilder admin)
    {
        // --- MODULE 5: DÂN CƯ & CƯ DÂN ---
        admin.MapGet("/residents", async (string? q, int? page, int? limit, CityState city, WorldServer world, WorldMap map, NpgsqlDataSource source) =>
        {
            var curPage = Math.Max(1, page ?? 1);
            var curLimit = Math.Clamp(limit ?? 25, 5, 100);
            var offset = (curPage - 1) * curLimit;
            var filter = string.IsNullOrWhiteSpace(q) ? null : $"%{q.Trim()}%";
            await using var db = await source.OpenConnectionAsync();

            var summary = await db.QuerySingleAsync("""
                SELECT
                  count(*) FILTER (WHERE deleted_at IS NULL)::int AS total_characters,
                  count(*) FILTER (WHERE deleted_at IS NULL AND display_gender = 'male')::int AS male,
                  count(*) FILTER (WHERE deleted_at IS NULL AND display_gender = 'female')::int AS female,
                  count(*) FILTER (WHERE deleted_at IS NULL AND display_gender = 'unspecified')::int AS unspecified,
                  count(*) FILTER (WHERE deleted_at IS NULL AND age < 25)::int AS age_18_24,
                  count(*) FILTER (WHERE deleted_at IS NULL AND age BETWEEN 25 AND 54)::int AS age_25_54,
                  count(*) FILTER (WHERE deleted_at IS NULL AND age >= 55)::int AS age_55_plus,
                  (SELECT count(DISTINCT character_id)::int FROM employment WHERE ended_at IS NULL) AS employed_characters,
                  (SELECT count(DISTINCT character_id)::int FROM parcel_ownership WHERE released_at IS NULL AND owner_type = 'character') AS homeowner_characters
                FROM characters
                """);

            var total = await db.ExecuteScalarAsync<int>("""
                SELECT count(*)::int FROM characters c
                JOIN users u ON u.id = c.user_id
                WHERE c.deleted_at IS NULL
                  AND (@filter IS NULL OR c.name::text ILIKE @filter OR u.username::text ILIKE @filter)
                """, new { filter });

            var items = await db.QueryAsync("""
                SELECT c.id, c.name::text AS name, c.age::int AS age, c.display_gender AS "displayGender",
                  u.id AS "userId", u.username::text AS username, u.status AS "accountStatus",
                  coalesce(la.balance, 0) AS "cashCents",
                  (SELECT count(*)::int FROM parcel_ownership po WHERE po.character_id = c.id AND po.released_at IS NULL) AS "parcelCount",
                  (SELECT e.job_title FROM employment e WHERE e.character_id = c.id AND e.ended_at IS NULL ORDER BY e.started_at DESC LIMIT 1) AS "jobTitle",
                  (SELECT p.parcel_code FROM starter_grants sg JOIN land_parcels p ON p.id = sg.parcel_id WHERE sg.user_id = c.user_id LIMIT 1) AS "homeCode",
                  c.created_at AS "createdAt"
                FROM characters c
                JOIN users u ON u.id = c.user_id
                LEFT JOIN wallets w ON w.character_id = c.id
                LEFT JOIN ledger_accounts la ON la.id = w.ledger_account_id
                WHERE c.deleted_at IS NULL
                  AND (@filter IS NULL OR c.name::text ILIKE @filter OR u.username::text ILIKE @filter)
                ORDER BY c.created_at DESC
                LIMIT @curLimit OFFSET @offset
                """, new { filter, curLimit, offset });

            var npcAll = world.Residents.All.ToArray();
            var npcOutdoors = npcAll.Count(r => r.Actor.Space == 0);
            var reports = city.Reports();

            return Reply.Ok(new
            {
                simulatedPopulation = city.Population,
                employmentRate = Math.Round(city.Employment(reports), 4),
                npcLive = new
                {
                    total = npcAll.Length,
                    outdoors = npcOutdoors,
                    indoors = npcAll.Length - npcOutdoors,
                    sample = npcAll.Take(24).Select(r => new { r.Actor.Id, r.Actor.Name, x = Math.Round(r.Actor.X, 1), z = Math.Round(r.Actor.Z, 1), r.Actor.Motion, r.Actor.Space })
                },
                wards = reports.Select((r, i) => new { name = map.Wards[i].Name, district = map.Wards[i].District, r.Population, housing = (int)r.Stock.Housing, jobs = (int)r.Stock.Jobs, occupancy = Math.Round(r.Occupancy, 3) }),
                charactersSummary = summary,
                characters = items,
                meta = new { page = curPage, limit = curLimit, total }
            });
        }).RequireScope(AdminScope.ResidentsRead);

        // --- MODULE 6: KINH TẾ & TÀI CHÍNH ---
        admin.MapGet("/economy", async (int? days, NpgsqlDataSource source) =>
        {
            var span = Math.Clamp(days ?? 30, 1, 365);
            await using var db = await source.OpenConnectionAsync();

            var accounts = await db.QueryAsync("""
                SELECT code, kind, balance, min_balance AS "minBalance"
                FROM ledger_accounts
                WHERE code IN ('CITY_TREASURY', 'ISSUANCE', 'BANK_RESERVE')
                ORDER BY code
                """);
            var supply = await db.QuerySingleAsync("SELECT issued_cents AS \"issuedCents\", cap_cents AS \"capCents\" FROM money_supply");
            var treasuryFlow = await db.QueryAsync("""
                SELECT t.kind,
                  count(*)::int AS count,
                  coalesce(sum(e.amount) FILTER (WHERE e.amount > 0), 0)::bigint AS inflow,
                  coalesce(sum(-e.amount) FILTER (WHERE e.amount < 0), 0)::bigint AS outflow
                FROM ledger_entries e
                JOIN ledger_accounts a ON a.id = e.account_id AND a.code = 'CITY_TREASURY'
                JOIN ledger_transactions t ON t.id = e.transaction_id
                WHERE t.created_at >= now() - make_interval(days => @span)
                GROUP BY t.kind
                ORDER BY abs(coalesce(sum(e.amount), 0)) DESC
                """, new { span });

            var taxes = await db.QueryAsync("SELECT code, name, rate_bps::int AS \"rateBps\", updated_at AS \"updatedAt\" FROM taxes ORDER BY code");
            var history = (await db.QueryAsync("SELECT day, population, housing, jobs, quality::float8 AS quality, treasury, ended_at AS \"endedAt\" FROM city_days ORDER BY day DESC LIMIT @span", new { span })).Reverse();

            var businesses = await db.QueryAsync("""
                SELECT b.id, b.name::text AS name, b.industry, b.style, b.status, b.leased, b.staff::int AS staff,
                  b.created_at AS "createdAt", c.name::text AS "ownerName", p.parcel_code AS "parcelCode",
                  coalesce(la.balance, 0) AS balance,
                  coalesce((SELECT sum(d.revenue) FROM business_days d WHERE d.business_id = b.id), 0)::bigint AS "totalRevenue",
                  coalesce((SELECT sum(d.goods_cost + d.wages + d.lease) FROM business_days d WHERE d.business_id = b.id), 0)::bigint AS "totalCost",
                  coalesce((SELECT sum(d.customers) FROM business_days d WHERE d.business_id = b.id), 0)::int AS "totalCustomers"
                FROM businesses b
                LEFT JOIN characters c ON c.id = b.founder_character_id
                LEFT JOIN land_parcels p ON p.id = b.parcel_id
                LEFT JOIN ledger_accounts la ON la.business_id = b.id
                ORDER BY b.created_at DESC
                LIMIT 100
                """);

            var loans = await db.QuerySingleAsync("""
                SELECT
                  count(*)::int AS total,
                  count(*) FILTER (WHERE status = 'active')::int AS active,
                  count(*) FILTER (WHERE status = 'defaulted')::int AS defaulted,
                  coalesce(sum(outstanding) FILTER (WHERE status = 'active'), 0)::bigint AS "totalOutstanding"
                FROM loans
                """);

            var totalGems = await db.ExecuteScalarAsync<long>("SELECT coalesce(sum(balance), 0)::bigint FROM gem_wallets");
            var playerCashTotal = await db.ExecuteScalarAsync<long>("SELECT coalesce(sum(balance), 0)::bigint FROM ledger_accounts WHERE kind = 'wallet'");
            var bankDepositTotal = await db.ExecuteScalarAsync<long>("SELECT coalesce(sum(balance), 0)::bigint FROM ledger_accounts WHERE kind = 'bank'");

            return Reply.Ok(new
            {
                span, accounts, supply, treasuryFlow, taxes, history, businesses, loans,
                totals = new { totalGems, playerCashTotal, bankDepositTotal }
            });
        }).RequireScope(AdminScope.EconomyRead);

        admin.MapPatch("/taxes/{code}", async (string code, TaxUpdateRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            if (r.RateBps is < 0 or > 5000) throw AppException.Invalid("Thuế suất phải nằm trong khoảng 0% đến 50% (0–5000 bps).");
            var reason = AdminAuth.NeedReason(r.Reason);
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var before = await db.QuerySingleOrDefaultAsync("SELECT code, name, rate_bps::int AS rate_bps FROM taxes WHERE code = @code FOR UPDATE", new { code }) ?? throw AppException.NotFound("Thuế");
            await db.ExecuteAsync("UPDATE taxes SET rate_bps = @RateBps, updated_at = now() WHERE code = @code", new { code, r.RateBps });
            var after = new { code, rate_bps = r.RateBps };
            await AdminAuth.WriteAuditAsync(db, h, "economy", "tax.update", "tax", code, reason, before, after, "warning");
            await tx.CommitAsync();
            return Reply.Ok(after);
        }).RequireScope(AdminScope.EconomyWrite);

        admin.MapPatch("/businesses/{id:guid}/status", async (Guid id, BusinessStatusRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            if (r.Status is not ("active" or "suspended")) throw AppException.Invalid("Trạng thái hợp lệ: active hoặc suspended.");
            var reason = AdminAuth.NeedReason(r.Reason);
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var before = await db.QuerySingleOrDefaultAsync("SELECT id, name::text AS name, status FROM businesses WHERE id = @id FOR UPDATE", new { id }) ?? throw AppException.NotFound("Doanh nghiệp");
            if ((string)before.status == "closed") throw AppException.Conflict("already_closed", "Doanh nghiệp đã đóng cửa vĩnh viễn, không thể mở lại.");
            await db.ExecuteAsync("UPDATE businesses SET status = @Status WHERE id = @id", new { id, r.Status });
            await AdminAuth.WriteAuditAsync(db, h, "economy", "business.status", "business", id.ToString(), reason, before, new { id, status = r.Status }, "warning");
            await tx.CommitAsync();
            return Reply.Ok(new { id, status = r.Status });
        }).RequireScope(AdminScope.EconomyWrite);

        admin.MapPost("/treasury/adjust", async (TreasuryAdjustRequest r, NpgsqlDataSource source, HttpContext h) =>
        {
            var key = h.Request.Headers["Idempotency-Key"].ToString();
            if (key.Length is < 8 or > 100) throw AppException.Invalid("Thiếu header Idempotency-Key (8–100 ký tự).");
            if (r.AmountCents == 0 || Math.Abs((decimal)r.AmountCents) > 50_000_000_000m)
                throw AppException.Invalid("Số tiền điều chỉnh không hợp lệ (tối đa ±500.000.000 RC mỗi lần).");
            var reason = AdminAuth.NeedReason(r.Reason);
            await using var db = await source.OpenConnectionAsync();
            await using var tx = await db.BeginTransactionAsync();
            var before = await CityLedger.TreasuryAsync(db);
            var ok = await CityLedger.MoveAsync(db, r.AmountCents, "reward", $"admin:{key}", $"Điều chỉnh ngân sách bởi Admin: {reason}");
            if (!ok) throw AppException.Conflict("insufficient_treasury", "Ngân sách thành phố không đủ để trừ số tiền này.");
            var after = await CityLedger.TreasuryAsync(db);
            await AdminAuth.WriteAuditAsync(db, h, "economy", "treasury.adjust", "ledger_account", "CITY_TREASURY", reason, new { balance = before }, new { balance = after, delta = r.AmountCents }, "critical");
            await tx.CommitAsync();
            return Reply.Ok(new { before, after, delta = r.AmountCents });
        }).RequireScope(AdminScope.TreasuryAdjust);
    }
}
