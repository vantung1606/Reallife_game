using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Realm.Domain;

namespace Realm.IntegrationTests;

/// <summary>The tasks of the day and the path of ten chapters.</summary>
public sealed partial class WorldTests
{
    private static Task MetAsync(Guid c, int people) => OwnerSqlAsync($"INSERT INTO npc_acquaintances(character_id, npc_id) SELECT '{c}', id FROM npc_profiles ORDER BY id LIMIT {people} ON CONFLICT DO NOTHING");
    private static Task<HttpResponseMessage> StepAsync(Player p, Guid c, string path) => p.Http.PostAsJsonAsync($"/api/v1/characters/{c}/journey/{path}", new { });

    [Fact]
    public async Task A_task_of_the_day_pays_once_and_only_when_it_was_done()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); var view = await p.Http.GetAsync($"/api/v1/characters/{c}/journey").DataAsync();
        Assert.Equal(3, view.GetProperty("tasks").GetArrayLength()); Assert.Equal(10, view.GetProperty("path").GetArrayLength()); Assert.Equal(0, view.GetProperty("at").GetInt32()); Assert.All(view.GetProperty("tasks").EnumerateArray(), t => Assert.False(t.GetProperty("claimed").GetBoolean()));
        await StepAsync(p, c, "daily/shift").FailsAsync(409, "not_done"); await StepAsync(p, c, "daily/nothing").FailsAsync(404, "not_found"); await StepAsync(p, c, "daily").FailsAsync(409, "not_done"); await StepAsync(p, c, "path/arrive").FailsAsync(409, "not_done");
        await WorkedAsync(c, 1, "(now() - interval '2 days')"); await StepAsync(p, c, "daily/shift").FailsAsync(409, "not_done");   // another day does not count
        await WorkedAsync(c, 1, "(now() + interval '3 minutes')"); var cash = await CashAsync(c);
        var all = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => StepAsync(p, c, "daily/shift"))); Assert.Single(all, r => r.StatusCode == HttpStatusCode.OK); Assert.Equal(3, all.Count(r => r.StatusCode == HttpStatusCode.Conflict)); Assert.Equal(cash + Journey.DailyReward, await CashAsync(c));
        view = await p.Http.GetAsync($"/api/v1/characters/{c}/journey").DataAsync(); Assert.True(view.GetProperty("tasks").EnumerateArray().Single(t => t.GetProperty("code").GetString() == "shift").GetProperty("claimed").GetBoolean());
        var second = await RealmFixture.CreateCharacterAsync(p); await WorkedAsync(second, 1, "(now() + interval '3 minutes')"); await StepAsync(p, second, "daily/shift").FailsAsync(409, "claimed");   // once per account
        var stranger = await realm.RegisterAsync(); await stranger.Http.GetAsync($"/api/v1/characters/{c}/journey").FailsAsync(404, "not_found"); await StepAsync(stranger, c, "daily/shift").FailsAsync(404, "not_found"); await StepAsync(stranger, c, "path/arrive").FailsAsync(404, "not_found");
    }

    [Fact]
    public async Task Everything_of_a_day_brings_diamonds()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await WorkedAsync(c, 3, "(now() + interval '9 minutes')"); await MetAsync(c, 3);
        // The third task changes from day to day: every one of them is done here.
        await OwnerSqlAsync($"""
            DO $$ DECLARE e uuid; t uuid; w uuid; b uuid; BEGIN
              SELECT ledger_account_id INTO w FROM wallets WHERE character_id = '{c}'; SELECT ledger_account_id INTO b FROM bank_accounts WHERE character_id = '{c}' LIMIT 1;
              INSERT INTO employment(character_id, job_title, hourly_wage, ended_at) SELECT '{c}', title, hourly_wage, now() FROM job_types WHERE code = 'courier' RETURNING id INTO e;
              INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key) VALUES ('salary', 'test:{c}', 'courier-shift') RETURNING id INTO t;
              INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t, id, CASE WHEN id = w THEN 10000 ELSE -10000 END, 0 FROM ledger_accounts WHERE id = w OR code = 'CITY_TREASURY';
              INSERT INTO salaries(employment_id, period_start, period_end, gross, tax, ledger_transaction_id) VALUES (e, now(), now() + interval '1 minute', 10000, 0, t);
              INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key) VALUES ('purchase', 'test:{c}', 'meal:test') RETURNING id INTO t;
              INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) SELECT t, id, CASE WHEN id = w THEN -100 ELSE 100 END, 0 FROM ledger_accounts WHERE id = w OR code = 'CITY_TREASURY';
              IF b IS NOT NULL THEN
                INSERT INTO ledger_transactions(kind, idempotency_scope, idempotency_key) VALUES ('deposit', 'test:{c}', 'saved-test') RETURNING id INTO t;
                INSERT INTO ledger_entries(transaction_id, account_id, amount, balance_after) VALUES (t, w, -10000, 0), (t, b, 10000, 0); END IF;
              INSERT INTO character_furniture(character_id, item_code, acquired_at) SELECT '{c}', code, now() + interval '1 second' FROM household_items LIMIT 1; END $$
            """);
        var view = await p.Http.GetAsync($"/api/v1/characters/{c}/journey").DataAsync(); Assert.True(view.GetProperty("bonus").GetProperty("ready").GetBoolean(), view.GetRawText()); var gems = await GemsAsync(p, c);
        Assert.Equal(Journey.DailyGems, (await StepAsync(p, c, "daily").DataAsync()).GetProperty("gems").GetInt32()); Assert.Equal(gems + Journey.DailyGems, await GemsAsync(p, c)); await StepAsync(p, c, "daily").FailsAsync(409, "claimed");
    }

    [Fact]
    public async Task The_path_goes_chapter_by_chapter_and_ends_with_signing_plans()
    {
        var p = await realm.RegisterAsync(); var c = await RealmFixture.CreateCharacterAsync(p); await WorkedAsync(c, 2, "(now() + interval '6 minutes')"); await MetAsync(c, 2); await OwnerSqlAsync($"UPDATE tutorial_progress SET done = 7 WHERE character_id = '{c}'");
        if (await RealmFixture.ScalarAsync<long>("SELECT count(*) FROM tutorial_progress WHERE character_id = $1", c) == 0) await OwnerSqlAsync($"INSERT INTO tutorial_progress(character_id, done) VALUES ('{c}', 7)");
        var view = await p.Http.GetAsync($"/api/v1/characters/{c}/journey").DataAsync(); Assert.True(view.GetProperty("path")[0].GetProperty("ready").GetBoolean(), view.GetProperty("path")[0].GetRawText()); await StepAsync(p, c, "path/footing").FailsAsync(409, "not_done");
        var cash = await CashAsync(c); var all = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => StepAsync(p, c, "path/arrive"))); Assert.Single(all, r => r.StatusCode == HttpStatusCode.OK); Assert.Equal(cash + Journey.Path[0].Reward, await CashAsync(c));
        view = await p.Http.GetAsync($"/api/v1/characters/{c}/journey").DataAsync(); Assert.Equal(1, view.GetProperty("at").GetInt32()); Assert.True(view.GetProperty("path")[0].GetProperty("done").GetBoolean());

        // The office of the city proposes something for a ward; only the chief architect may sign it, and only one a day.
        async Task<Guid> OpenAsync(string service) => await RealmFixture.ScalarAsync<Guid>($"INSERT INTO city_proposals(kind, ward_id, plan, title, cost, residents_yes, closes_at) SELECT 'service', id, '{{\"service\":\"{service}\"}}', 'Thử {service}', 100, 0, now() + interval '1 hour' FROM wards ORDER BY id LIMIT 1 RETURNING id");
        await OwnerSqlAsync("DELETE FROM proposal_votes WHERE proposal_id IN (SELECT id FROM city_proposals WHERE status = 'open'); UPDATE city_proposals SET status = 'vetoed', decided_at = now() WHERE status = 'open' AND kind = 'service'");
        Guid one = await OpenAsync("waste"), two = await OpenAsync("internet"); Task<HttpResponseMessage> Sign(Player who, Guid as_, Guid id) => who.Http.PostAsJsonAsync($"/api/v1/city/proposals/{id}/sign", new { characterId = as_ });
        await Sign(p, c, one).FailsAsync(403, "rank");
        // The other nine chapters are written down with payments the test made before.
        await WorkedAsync(c, 9, "(now() + interval '40 minutes')"); await OwnerSqlAsync($"INSERT INTO path_steps(character_id, code, ledger_transaction_id) SELECT '{c}', p.code, t.id FROM unnest(ARRAY[{string.Join(',', Journey.Path.Skip(1).Select(x => $"'{x.Code}'"))}]) WITH ORDINALITY AS p(code, n) JOIN (SELECT id, row_number() OVER () AS n FROM ledger_transactions WHERE idempotency_scope = 'test:{c}') t ON t.n = p.n");
        var me = (await p.Http.GetAsync($"/api/v1/city?character={c}").DataAsync()).GetProperty("me"); Assert.Equal("architect", me.GetProperty("rank").GetString()); Assert.False(me.GetProperty("signed").GetBoolean());
        var stranger = await realm.RegisterAsync(); await Sign(stranger, c, one).FailsAsync(404, "not_found"); await Sign(p, c, Guid.NewGuid()).FailsAsync(404, "not_found");
        await Sign(p, c, one).DataAsync(); Assert.Equal("accepted", await RealmFixture.ScalarAsync<string>("SELECT status FROM city_proposals WHERE id = $1", one)); await Sign(p, c, two).FailsAsync(409, "signed_today"); Assert.Equal("open", await RealmFixture.ScalarAsync<string>("SELECT status FROM city_proposals WHERE id = $1", two));
        Assert.True((await p.Http.GetAsync($"/api/v1/city?character={c}").DataAsync()).GetProperty("me").GetProperty("signed").GetBoolean()); await OwnerSqlAsync($"UPDATE city_proposals SET status = 'vetoed', decided_at = now() WHERE id = '{two}'");
    }
}
