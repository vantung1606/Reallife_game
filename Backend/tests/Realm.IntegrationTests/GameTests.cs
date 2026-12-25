using System.Net.Http.Json;
using Npgsql;
using Realm.Migrations;

namespace Realm.IntegrationTests;

[Collection("realm")]
public class GameTests(RealmFixture realm)
{
    private sealed record Offer(Guid ParcelId, Guid ListingId, long Price);

    private static async Task<Offer> CheapListingAsync(Player p)
    {
        // Takes a different government lot for each caller, so tests do not compete.
        var id = await RealmFixture.ScalarAsync<Guid>("SELECT pl.id FROM property_listings pl WHERE pl.status='active' AND pl.price < 400000 ORDER BY random() LIMIT 1");
        var parcel = await RealmFixture.ScalarAsync<Guid>("SELECT parcel_id FROM property_listings WHERE id = $1", id);
        return new(parcel, id, (await p.Http.GetAsync($"/api/v1/parcels/{parcel}").DataAsync()).GetProperty("listing").GetProperty("price").GetInt64());
    }

    private static async Task<HttpResponseMessage> Buy(Player p, Guid character, Offer offer, string key, long? price = null)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/listings/{offer.ListingId}/purchase") { Content = JsonContent.Create(new { characterId = character, expectedPrice = price ?? offer.Price }) };
        request.Headers.Add("Idempotency-Key", key);
        return await p.Http.SendAsync(request);
    }

    private static string Key() => Guid.NewGuid().ToString();
    private static async Task<long> Balance(Player p, Guid character) => (await p.Http.GetAsync($"/api/v1/characters/{character}/wallet").DataAsync()).GetProperty("balance").GetInt64();
    private static async Task AssertBooksBalance() => Assert.Equal(0m, await RealmFixture.ScalarAsync<decimal>("SELECT sum(balance) FROM ledger_accounts"));

    [Fact]
    public async Task Character_gets_stats_wardrobe_and_one_grant_per_account()
    {
        var p = await realm.RegisterAsync();
        var first = await RealmFixture.CreateCharacterAsync(p);
        var second = await RealmFixture.CreateCharacterAsync(p);
        Assert.Equal(500_000, await Balance(p, first));
        Assert.Equal(0, await Balance(p, second));
        var stats = (await p.Http.GetAsync($"/api/v1/characters/{first}").DataAsync()).GetProperty("stats").EnumerateArray().ToDictionary(s => s.GetProperty("key").GetString()!, s => s.GetProperty("value").GetDecimal());
        Assert.Equal(500_000, stats["cash"]);
        Assert.Equal(100, stats["health"]);
        await p.Http.PutAsJsonAsync($"/api/v1/characters/{first}/outfits", new { name = "Đi chơi", items = new[] { "top_polo", "bottom_jeans" }, equip = true }).DataAsync();
        await p.Http.PutAsJsonAsync($"/api/v1/characters/{first}/outfits", new { name = "Gian lận", items = new[] { "top_suit" }, equip = true }).FailsAsync(400, "invalid_request");
        await AssertBooksBalance();
    }

    [Fact]
    public async Task Character_limit_holds_under_parallel_requests()
    {
        var p = await realm.RegisterAsync();
        await Task.WhenAll(Enumerable.Range(0, 8).Select(i => p.Http.PostAsJsonAsync("/api/v1/characters", new { name = "Song Song " + string.Concat(Guid.NewGuid().ToString("N")[..20].Select(c => (char)('a' + c % 26))), age = 30, displayGender = "male" })));
        Assert.Equal(3, (await p.Http.GetAsync("/api/v1/characters").DataAsync()).GetArrayLength());
    }

    [Fact]
    public async Task Invalid_appearance_is_rejected()
    {
        var p = await realm.RegisterAsync();
        await p.Http.PostAsJsonAsync("/api/v1/characters", new { name = "Khổng Lồ", age = 25, displayGender = "male", appearance = new Dictionary<string, decimal> { ["body.height_cm"] = 900 } }).FailsAsync(400, "invalid_request");
    }

    [Fact]
    public async Task Other_players_characters_are_invisible()
    {
        var (a, b) = (await realm.RegisterAsync(), await realm.RegisterAsync());
        var victim = await RealmFixture.CreateCharacterAsync(a);
        await b.Http.GetAsync($"/api/v1/characters/{victim}").FailsAsync(404, "not_found");
        await b.Http.GetAsync($"/api/v1/characters/{victim}/wallet").FailsAsync(404, "not_found");
        await b.Http.PutAsJsonAsync($"/api/v1/characters/{victim}/appearance", new { appearance = new { } }).FailsAsync(404, "not_found");
        await Buy(b, victim, await CheapListingAsync(b), Key()).FailsAsync(404, "not_found");
        await b.Http.PostAsJsonAsync("/api/v1/realtime/tickets", new { characterId = victim }).FailsAsync(404, "not_found");
    }

    [Fact]
    public async Task Address_search_is_accent_insensitive_and_paged()
    {
        var p = await realm.RegisterAsync();
        var hall = (await p.Http.GetAsync("/api/v1/addresses/search?q=toa thi chinh").DataAsync())[0];
        Assert.Equal("city_hall", hall.GetProperty("kind").GetString());
        Assert.StartsWith("1 Đại lộ Nova, Quảng Trường, Trung Tâm", hall.GetProperty("address").GetString());
        // Composed (NFC), decomposed (NFD) and upper-case Vietnamese must all find it.
        foreach (var q in new[] { "Tòa thị chính", "To\u0300a thi\u0323 chi\u0301nh", "TÒA THỊ CHÍNH" })
            Assert.Equal("city_hall", (await p.Http.GetAsync("/api/v1/addresses/search?q=" + Uri.EscapeDataString(q)).DataAsync())[0].GetProperty("kind").GetString());
        Assert.Equal(20, (await p.Http.GetAsync("/api/v1/addresses/search?limit=50&q=" + Uri.EscapeDataString("Đại lộ Nova")).DataAsync()).GetArrayLength());
        Assert.Equal("NVC-D02-W01-000005", (await p.Http.GetAsync("/api/v1/addresses/search?q=nvc-d02-w01-000005").DataAsync())[0].GetProperty("parcelCode").GetString());
        Assert.Equal(5, (await p.Http.GetAsync("/api/v1/addresses/search?q=ven song&limit=5").DataAsync()).GetArrayLength());
        Assert.Equal(0, (await p.Http.GetAsync("/api/v1/addresses/search?q=%25").DataAsync()).GetArrayLength());
    }

    [Fact]
    public async Task Renamed_street_is_still_found_by_its_old_name()
    {
        var p = await realm.RegisterAsync();
        await RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", "UPDATE streets SET name = 'Trần Văn Mới' WHERE name = 'Kho Vận'");
        Assert.Equal(20, (await p.Http.GetAsync("/api/v1/addresses/search?q=kho van&limit=50").DataAsync()).GetArrayLength());
        Assert.Equal(20, (await p.Http.GetAsync("/api/v1/addresses/search?q=tran van moi&limit=50").DataAsync()).GetArrayLength());
        Assert.Equal(1, await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM address_history WHERE old_name = 'Kho Vận'"));
    }

    [Fact]
    public async Task Purchase_then_resale_moves_money_tax_and_title_together()
    {
        var (a, b) = (await realm.RegisterAsync(), await realm.RegisterAsync());
        var (ca, cb) = (await RealmFixture.CreateCharacterAsync(a), await RealmFixture.CreateCharacterAsync(b));
        var offer = await CheapListingAsync(a);
        await Buy(a, ca, offer, Key(), offer.Price - 1).FailsAsync(409, "price_changed");
        await Buy(a, ca, offer, Key()).DataAsync();
        Assert.Equal(500_000 - offer.Price, await Balance(a, ca));

        await b.Http.PostAsJsonAsync($"/api/v1/parcels/{offer.ParcelId}/listings", new { characterId = cb, price = 100 }).FailsAsync(403, "not_owner");
        var listing = (await a.Http.PostAsJsonAsync($"/api/v1/parcels/{offer.ParcelId}/listings", new { characterId = ca, price = 100_000 }).DataAsync(201)).GetProperty("listingId").GetGuid();
        var resale = new Offer(offer.ParcelId, listing, 100_000);
        await Buy(a, ca, resale, Key()).FailsAsync(409, "self_trade");
        Assert.Equal(2_000, (await Buy(b, cb, resale, Key()).DataAsync()).GetProperty("tax").GetInt64());
        Assert.Equal(500_000 - offer.Price + 98_000, await Balance(a, ca));
        Assert.Equal(400_000, await Balance(b, cb));
        Assert.Equal(3, (await a.Http.GetAsync($"/api/v1/parcels/{offer.ParcelId}/history").DataAsync()).GetArrayLength());
        await AssertBooksBalance();
    }

    [Fact]
    public async Task Owned_land_is_marked_only_for_its_owner()
    {
        var buyer = await realm.RegisterAsync(); var other = await realm.RegisterAsync(); var character = await RealmFixture.CreateCharacterAsync(buyer);
        var listing = await RealmFixture.ScalarAsync<Guid>("SELECT id FROM property_listings WHERE status = 'active' AND price < 400000 ORDER BY price DESC LIMIT 1");
        var (parcel, price) = (await RealmFixture.ScalarAsync<Guid>("SELECT parcel_id FROM property_listings WHERE id = $1", listing), await RealmFixture.ScalarAsync<long>("SELECT price FROM property_listings WHERE id = $1", listing));
        var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/listings/{listing}/purchase") { Content = JsonContent.Create(new { characterId = character, expectedPrice = price }) };
        request.Headers.Add("Idempotency-Key", Guid.NewGuid().ToString());
        await buyer.Http.SendAsync(request).DataAsync();
        Assert.True((await buyer.Http.GetAsync($"/api/v1/parcels/{parcel}").DataAsync()).GetProperty("owner").GetProperty("mine").GetBoolean());
        var seen = (await other.Http.GetAsync($"/api/v1/parcels/{parcel}").DataAsync()).GetProperty("owner");
        Assert.False(seen.GetProperty("mine").GetBoolean());
        Assert.Equal(System.Text.Json.JsonValueKind.Null, seen.GetProperty("name").ValueKind);
        Assert.Equal(2, (await buyer.Http.GetAsync($"/api/v1/characters/{character}/parcels").DataAsync()).GetArrayLength());   // the starter home and this one
        Assert.Equal(0, (await other.Http.GetAsync($"/api/v1/characters/{character}/parcels").DataAsync()).GetArrayLength());
    }

    [Fact]
    public async Task Replayed_purchase_charges_once()
    {
        var p = await realm.RegisterAsync();
        var c = await RealmFixture.CreateCharacterAsync(p);
        var (offer, key) = (await CheapListingAsync(p), Key());
        var results = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => Buy(p, c, offer, key).DataAsync()));
        Assert.Single(results.Select(r => r.GetProperty("transactionId").GetGuid()).Distinct());
        Assert.Equal(500_000 - offer.Price, await Balance(p, c));
        var other = await CheapListingAsync(p);
        await Buy(p, c, other, key).FailsAsync(409, "idempotency_mismatch");
    }

    [Fact]
    public async Task Only_one_of_many_competing_buyers_wins()
    {
        var buyers = await Task.WhenAll(Enumerable.Range(0, 6).Select(async _ => { var p = await realm.RegisterAsync(); return (Player: p, Character: await RealmFixture.CreateCharacterAsync(p)); }));
        var offer = await CheapListingAsync(buyers[0].Player);
        var codes = await Task.WhenAll(buyers.Select(async b => (int)(await Buy(b.Player, b.Character, offer, Key())).StatusCode));
        Assert.Equal(1, codes.Count(c => c == 200));
        Assert.Equal(5, codes.Count(c => c == 409));
        var balances = await Task.WhenAll(buyers.Select(b => Balance(b.Player, b.Character)));
        Assert.Equal(5, balances.Count(x => x == 500_000));
        await AssertBooksBalance();
    }

    [Fact]
    public async Task Insufficient_funds_changes_nothing()
    {
        var p = await realm.RegisterAsync();
        await RealmFixture.CreateCharacterAsync(p);
        var poor = await RealmFixture.CreateCharacterAsync(p);
        var offer = await CheapListingAsync(p);
        await Buy(p, poor, offer, Key()).FailsAsync(409, "insufficient_funds");
        Assert.Equal("government", await RealmFixture.ScalarAsync<string>("SELECT owner_type FROM parcel_ownership WHERE parcel_id = $1 AND released_at IS NULL", offer.ParcelId));
        await AssertBooksBalance();
    }

    // Even a fully compromised API process, holding the API's database login, cannot do these.
    [Theory]
    [InlineData("UPDATE ledger_accounts SET balance = 999999999")]
    [InlineData("DELETE FROM ledger_entries")]
    [InlineData("UPDATE property_transactions SET price = 1")]
    [InlineData("DELETE FROM audit_logs")]
    [InlineData("INSERT INTO user_roles(user_id, role_code) SELECT id, 'admin' FROM users LIMIT 1")]
    [InlineData("INSERT INTO land_parcels SELECT * FROM land_parcels LIMIT 1")]
    [InlineData("UPDATE taxes SET rate_bps = 0")]
    [InlineData("CREATE TEMP TABLE ledger_entries (transaction_id uuid, amount bigint)")]
    [InlineData("INSERT INTO character_stat_changes(character_id, stat_key, new_value) SELECT id, 'speed', 1 FROM characters LIMIT 1")]
    public async Task Api_role_lacks_dangerous_rights(string sql)
    {
        var error = await Assert.ThrowsAsync<PostgresException>(() => RealmFixture.ExecuteAsync(RealmFixture.AppConnection, sql));
        Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
    }

    // Triggers and constraints bind the schema owner too.
    [Theory]
    [InlineData("DELETE FROM audit_logs", "23001")]
    [InlineData("UPDATE land_parcels SET parcel_code = 'NVC-D09-W09-000001' WHERE parcel_code = 'NVC-D01-W01-000001'", "23001")]
    [InlineData("DELETE FROM land_parcels", "23001")]
    [InlineData("TRUNCATE ledger_entries", "23001")]
    [InlineData("UPDATE parcel_ownership SET released_at = now() WHERE released_at IS NULL", "23514")]
    [InlineData("WITH t AS (INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key) VALUES ('transfer','x','unbalanced-1') RETURNING id) INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t.id, a.id, 500, 0 FROM t, ledger_accounts a WHERE a.code = 'CITY_TREASURY'", "23514")]
    public async Task Database_rejects_corrupting_changes(string sql, string state)
    {
        await RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", "INSERT INTO audit_logs(action) VALUES ('test.marker')");
        var error = await Assert.ThrowsAsync<PostgresException>(() => RealmFixture.ExecuteAsync(RealmFixture.OwnerConnection + ";Search Path=realm,public", sql));
        Assert.Equal(state, error.SqlState);
    }

    [Fact]
    public async Task Closed_ledger_transactions_and_listings_stay_closed()
    {
        var p = await realm.RegisterAsync();
        var c = await RealmFixture.CreateCharacterAsync(p);
        var offer = await CheapListingAsync(p);
        await Buy(p, c, offer, Key()).DataAsync();
        var app = RealmFixture.AppConnection;
        var append = await Assert.ThrowsAsync<PostgresException>(() => RealmFixture.ExecuteAsync(app, $"""
            INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after)
            SELECT t.id, a.id, 1, 0 FROM ledger_transactions t, ledger_accounts a WHERE t.kind = 'starting_grant' AND t.idempotency_key = (SELECT user_id::text FROM characters WHERE id = '{c}') AND a.code = 'CITY_TREASURY'
            """));
        Assert.Equal("23001", append.SqlState);
        var reopen = await Assert.ThrowsAsync<PostgresException>(() => RealmFixture.ExecuteAsync(app, $"UPDATE property_listings SET status = 'active', closed_at = NULL WHERE id = '{offer.ListingId}'"));
        Assert.Equal("23001", reopen.SqlState);
        var steal = await Assert.ThrowsAsync<PostgresException>(() => RealmFixture.ExecuteAsync(app, $"""
            UPDATE parcel_ownership SET released_at = now() WHERE parcel_id = '{offer.ParcelId}' AND released_at IS NULL;
            INSERT INTO parcel_ownership(parcel_id, owner_type) VALUES ('{offer.ParcelId}', 'government');
            """));
        Assert.Contains("no transfer record", steal.MessageText);
    }

    [Fact]
    public async Task Parallel_character_creation_does_not_exhaust_a_small_pool()
    {
        var players = await Task.WhenAll(Enumerable.Range(0, 9).Select(_ => realm.RegisterAsync()));
        await using var small = realm.CreateApp(100_000, RealmFixture.AppConnection + ";Maximum Pool Size=3;Timeout=5");
        var ids = await Task.WhenAll(players.Select(p =>
        {
            var http = small.CreateClient();
            http.DefaultRequestHeaders.Authorization = p.Http.DefaultRequestHeaders.Authorization;
            return RealmFixture.CreateCharacterAsync(p with { Http = http });
        }));
        Assert.Equal(9, ids.Distinct().Count());
    }

    [Fact]
    public async Task Realtime_ticket_works_once_and_needs_the_internal_key()
    {
        var p = await realm.RegisterAsync();
        var c = await RealmFixture.CreateCharacterAsync(p);
        var ticket = (await p.Http.PostAsJsonAsync("/api/v1/realtime/tickets", new { characterId = c }).DataAsync(201)).GetProperty("ticket").GetString();
        var http = realm.App.CreateClient();
        await http.PostAsJsonAsync("/internal/realtime/redeem", new { ticket }).FailsAsync(404, "not_found");
        http.DefaultRequestHeaders.Add("X-Internal-Key", Environment.GetEnvironmentVariable("Realm__InternalKey"));
        Assert.Equal(c.ToString(), (await http.PostAsJsonAsync("/internal/realtime/redeem", new { ticket }).DataAsync()).GetProperty("characterId").GetString());
        await http.PostAsJsonAsync("/internal/realtime/redeem", new { ticket }).FailsAsync(401, "invalid_ticket");
    }

    [Fact]
    public async Task Migrations_are_repeatable_and_detect_edited_files()
    {
        var applied = new List<string>();
        var runner = new MigrationRunner(RealmFixture.OwnerConnection, applied.Add);
        await runner.RunAsync(RealmFixture.MigrationsDir, RealmFixture.SeedsDir);
        Assert.Empty(applied);
        var copy = Directory.CreateTempSubdirectory().FullName;
        foreach (var file in Directory.GetFiles(RealmFixture.MigrationsDir)) File.Copy(file, Path.Combine(copy, Path.GetFileName(file)));
        await File.AppendAllTextAsync(Path.Combine(copy, "0003_geography.sql"), "-- edited");
        Assert.Contains("0003_geography.sql", (await Assert.ThrowsAsync<InvalidOperationException>(() => runner.RunAsync(copy, RealmFixture.SeedsDir))).Message);
    }
}
